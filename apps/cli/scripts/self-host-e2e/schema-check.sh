#!/usr/bin/env bash
#
# Fast self-host schema-bootstrap regression gate.
#
# Brings up ONLY the auth data plane (Postgres + the kortix-migrate one-shot +
# the API) and asserts that a FRESH database is fully
# provisioned: the migrate one-shot installs the non-kortix prerequisites
# and applies all migrations, the API serves, an owner can be
# bootstrapped, and authenticated reads resolve an account.
#
# This is the cheap counterpart to run.sh — it needs only the API image, so it
# is a quick PR gate against the "self-host boots an empty schema" regression.
# It does NOT exercise the frontend, llm-gateway, or the agent sandbox path;
# run.sh covers those.
#
# Requires: the API image to exist locally (default kortix/kortix-api:selfhost-local).

set -Eeuo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
CLI_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
CLI="bun run $CLI_ROOT/src/index.ts"

INSTANCE=${INSTANCE:-selfhost-schema-$(date +%s)}
API_IMAGE=${API_IMAGE:-kortix/kortix-api:selfhost-local}
EMAIL=${EMAIL:-owner-$INSTANCE@kortix.local}
PASSWORD=${PASSWORD:-kortix-schema-pass}
CONFIG_DIR="$HOME/.config/kortix/self-host/$INSTANCE"
COOKIE_JAR="$CONFIG_DIR/better-auth-cookies.txt"
KEEP_ON_FAIL=${KEEP_ON_FAIL:-false}

GREEN=$'\033[0;32m'; RED=$'\033[0;31m'; DIM=$'\033[2m'; BOLD=$'\033[1m'; RESET=$'\033[0m'
section() { printf "\n${BOLD}== %s ==${RESET}\n" "$1"; }
ok() { printf "  ${GREEN}✓${RESET} %s\n" "$1"; }
note() { printf "  ${DIM}%s${RESET}\n" "$1"; }
die() { printf "  ${RED}✗${RESET} %s\n" "$1" >&2; exit 1; }

compose() { docker compose --project-name "kortix-$INSTANCE" --env-file "$CONFIG_DIR/.env" -f "$CONFIG_DIR/docker-compose.yml" "$@"; }
psqls() { compose exec -T postgres psql -v ON_ERROR_STOP=0 -tAU postgres -d postgres "$@" 2>&1; }

cleanup() {
  local rc=$?
  set +e
  if [ "$rc" -ne 0 ] && [ "$KEEP_ON_FAIL" = "true" ]; then
    note "Keeping failed stack for inspection: $INSTANCE"; return "$rc"
  fi
  compose down --remove-orphans --volumes >/dev/null 2>&1
}
trap cleanup EXIT

section "Allocate Isolated Ports"
read -r FRONTEND_PORT API_PORT POSTGRES_PORT <<<"$(python3 - <<'PY'
import socket
ports=[]
for _ in range(3):
    s=socket.socket(); s.bind(("127.0.0.1",0)); ports.append(s.getsockname()[1])
print(" ".join(map(str, ports)))
PY
)"
ok "instance $INSTANCE (api port $API_PORT)"

section "CLI Self-host Setup"
$CLI self-host init --instance "$INSTANCE" >/dev/null
# Schema-only gate: this never provisions a sandbox. The auth-only config
# disables sandbox providers so missing Daytona credentials are non-fatal.
$CLI self-host env set --instance "$INSTANCE" \
  "API_PUBLIC_URL=http://localhost:$API_PORT" \
  "API_PORT=$API_PORT" "POSTGRES_PORT=$POSTGRES_PORT" \
  "FRONTEND_PORT=$FRONTEND_PORT" \
  "ALLOWED_SANDBOX_PROVIDERS=none" \
  "KORTIX_LOCAL_IMAGES=true" \
  "API_IMAGE=$API_IMAGE" >/dev/null
ok "config initialized"

section "Bring Up Auth Data Plane (postgres, migrate, api)"
compose up -d postgres kortix-api
ok "compose up"

section "Schema Bootstrap (migrate one-shot)"
MIGRATE_EXIT=$(docker inspect -f '{{.State.ExitCode}}' "kortix-$INSTANCE-kortix-migrate-1" 2>/dev/null || echo missing)
[ "$MIGRATE_EXIT" = "0" ] || { compose logs kortix-migrate 2>&1 | tail -30 >&2; die "kortix-migrate one-shot failed (exit=$MIGRATE_EXIT)"; }
ok "kortix-migrate one-shot completed (exit 0)"

KTABLES=$(psqls -c "select count(*) from information_schema.tables where table_schema='kortix'" | tr -d '[:space:]')
[ "${KTABLES:-0}" -ge 50 ] || die "expected >=50 kortix tables, got '$KTABLES'"
ok "kortix schema provisioned ($KTABLES tables)"
[ "$(psqls -c "select to_regclass('kortix.account_members')")" = "kortix.account_members" ] || die "kortix.account_members missing"
ok "kortix account tables present"
[ "$(psqls -c "select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='auth' and c.relname='users' and t.tgname='on_auth_user_created'")" = "0" ] || die "legacy basejump signup trigger still installed"
ok "no basejump signup trigger (accounts are kortix-native)"

section "API Health"
START=$(date +%s)
until curl -fsS "http://localhost:$API_PORT/v1/health" >/dev/null 2>&1; do
  [ $(( $(date +%s) - START )) -ge 120 ] && { compose logs kortix-api 2>&1 | tail -30 >&2; die "API never became healthy"; }
  sleep 2
done
ok "API healthy"

section "Bootstrap Owner + Authenticated Read"
BODY=$(printf '{"email":"%s","password":"%s"}' "$EMAIL" "$PASSWORD")
PRE=$(curl -fsS "http://localhost:$API_PORT/v1/setup/install-status")
printf '%s' "$PRE" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin).get("installed") is False else 1)' || die "expected install-status false before bootstrap: $PRE"
ok "install-status reports uninstalled"
BO=$(curl -fsS -X POST "http://localhost:$API_PORT/v1/setup/bootstrap-owner" -H 'content-type: application/json' -d "$BODY")
printf '%s' "$BO" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin).get("success") else 1)' || die "bootstrap-owner failed: $BO"
ok "owner bootstrapped"

POST=$(curl -fsS "http://localhost:$API_PORT/v1/setup/install-status")
printf '%s' "$POST" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin).get("installed") is True else 1)' || die "expected install-status true after bootstrap: $POST"
ok "install-status reports installed"

SIGNIN=$(curl -fsS -c "$COOKIE_JAR" -b "$COOKIE_JAR" -X POST "http://localhost:$API_PORT/v1/auth/sign-in/email" \
  -H 'content-type: application/json' -d "$BODY")
printf '%s' "$SIGNIN" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin).get("user",{}).get("id") else 1)' || die "Better Auth sign-in failed: $SIGNIN"
ok "Better Auth sign-in works"

ACC=$(curl -fsS -b "$COOKIE_JAR" "http://localhost:$API_PORT/v1/accounts")
printf '%s' "$ACC" | python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if d and d[0].get("account_id") else 1)' || die "GET /v1/accounts did not resolve an account: $ACC"
ok "authenticated GET /v1/accounts resolves owner account"
PROJ=$(curl -fsS -b "$COOKIE_JAR" "http://localhost:$API_PORT/v1/projects")
printf '%s' "$PROJ" | python3 -c 'import json,sys; json.load(sys.stdin)' >/dev/null || die "GET /v1/projects failed: $PROJ"
ok "authenticated GET /v1/projects works"

section "Result"
ok "self-host schema-bootstrap check passed"
