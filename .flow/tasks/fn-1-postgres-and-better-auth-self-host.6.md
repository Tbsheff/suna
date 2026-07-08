---
satisfies: [R1, R6, R11, R14, R16]
---

## Description
Update the self-host CLI generator so fresh installs use normal Postgres and Better Auth, not Supabase Auth/REST/Kong. The generated runtime should expose the new auth/env contract and continue to run migrations before the API serves traffic.

**Size:** M
**Files:** `apps/cli/src/commands/self-host.ts`, `apps/cli/README.md`, `apps/cli/DESIGN.md`, `apps/cli/scripts/self-host-e2e/*`, generated env/compose tests.

## Approach
- Replace `supabase-db` image/topology with a normal Postgres service or a clearly named `postgres` service.
- Remove GoTrue, PostgREST, Kong, Supabase anon/service JWT generation, and Supabase role bootstrap from new self-host compose.
- Generate the config names introduced by task 1: `KORTIX_AUTH_PROVIDER=better_auth`, `KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_TRUSTED_ORIGINS`, cookie settings, `BETTER_AUTH_EXPOSED_HEADERS`, bearer/JWT toggles, `BETTER_AUTH_BROWSER_API_AUTH_MODE`, `BETTER_AUTH_PREVIEW_CREDENTIAL_MODE`, and the existing `API_KEY_SECRET` required to sign task 3's opaque preview credentials.
- Add or preserve an auth-only self-host smoke path that stops before sandbox provisioning and does not require Daytona credentials.
- Ensure auth-only smoke creates the owner through the existing `/v1/setup/bootstrap-owner` route and verifies `/v1/setup/install-status`; in fresh Better Auth mode install status only becomes true when a Better Auth user and matching Kortix personal owner/member exist.
- Generate auth-only mode config that disables sandbox providers or makes sandbox validation non-fatal so the API can start for auth smoke checks.
- Ensure generated frontend env exposes Better Auth/API config and does not require Supabase public URL or anon key for the shipped web bundle.
- Generate the public web auth mode vars task 4 actually reads: `KORTIX_PUBLIC_AUTH_PROVIDER=better_auth` / `KORTIX_PUBLIC_AUTH_DEPLOYMENT_MODE=fresh_self_host` (or the existing `NEXT_PUBLIC_*` equivalents). The web then derives SDK `browserAuthMode: "cookie"` internally; do not expect a public `BETTER_AUTH_BROWSER_API_AUTH_MODE` read in `apps/web/src/lib/env-config.ts`.
- Wire the generated migrator to the task 2 `packages/db/scripts/migrate.ts up` behavior: with `KORTIX_AUTH_PROVIDER=better_auth` and `KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host`, it runs the no-GoTrue `better_auth_fresh_self_host` bootstrap shims automatically.
- For auth-only generated config, prefer `ALLOWED_SANDBOX_PROVIDERS=none` so startup treats sandbox credentials as non-fatal and sandbox-dependent routes return the existing unavailable response.
- Keep old Supabase runtime only if explicitly added as a legacy migration mode, not the default fresh install path.

## Investigation targets
**Required**
- `apps/cli/src/commands/self-host.ts:70` — current self-host env shape.
- `apps/cli/src/commands/self-host.ts:887` — generated Supabase compose topology.
- `apps/cli/src/commands/self-host.ts:1098` — Supabase roles/auth schema bootstrap.
- `apps/cli/src/commands/self-host.ts:1308` — Supabase JWT generation.
- `apps/web/src/lib/env-config.ts:28` — current public Supabase env.

**Optional**
- `.github/workflows/self-host-e2e.yml` — CI self-host expectations.
- `tests/e2e/helpers/self-host.ts:38` — expected container names.

## Key context
Removing Supabase services before Better Auth setup/bootstrap/web auth works will break E2E. This task depends on runtime, API middleware, web auth, and owner bootstrap for that reason. Task 2 already made the DB migrator understand fresh Better Auth self-host mode; this task should generate env/compose that selects that existing path, not reimplement migration bootstrap logic.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 shipped exact `BETTER_AUTH_*` env names and the cookie-first browser auth contract, not only a conceptual env boundary. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.2 used `better_auth_fresh_self_host` bootstrap shims and `ALLOWED_SANDBOX_PROVIDERS=none`/provider-unavailable behavior, not a future CLI-owned migration rewrite. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.3 signs opaque preview credentials with the existing `API_KEY_SECRET`, so generated fresh self-host env must include it. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.4 derives web cookie mode from `KORTIX_PUBLIC_AUTH_PROVIDER`/`KORTIX_PUBLIC_AUTH_DEPLOYMENT_MODE` and SDK `browserAuthMode`, not from a direct public `BETTER_AUTH_BROWSER_API_AUTH_MODE` env read. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.5 kept legacy Supabase owner bootstrap outside fresh Better Auth mode and made fresh install status depend on complete Better Auth plus Kortix personal-owner state. -->

## Acceptance
- [ ] Generated compose has Postgres, API, web, migrator, and existing non-auth services but no GoTrue/PostgREST/Kong in the fresh path.
- [ ] Generated `.env` uses Better Auth and database variables instead of Supabase public/admin variables.
- [ ] Generated DB init invokes the existing fresh Better Auth migrator path and does not wait on GoTrue; any `auth`, `basejump`, or Supabase role objects are only the deliberate compatibility shims installed by task 2.
- [ ] Existing `kortix self-host` commands still start, stop, configure, and report status for the new service names.
- [ ] Self-host scripts expose an auth-only smoke mode for Postgres, Better Auth, owner bootstrap, login, accounts, and projects without Daytona credentials.
- [ ] Auth-only smoke proves owner bootstrap through `/v1/setup/bootstrap-owner` and verifies `/v1/setup/install-status` after the Better Auth user and Kortix personal owner/member converge.
- [ ] Auth-only generated config starts the API with sandbox provisioning disabled (`ALLOWED_SANDBOX_PROVIDERS=none`) or clearly unavailable, not fatal.
- [ ] Generated frontend/API env matches the cookie-first `BROWSER_API_AUTH_CONTRACT` from task 1 and task 4's actual public web env seam plus SDK `browserAuthMode` fallback.

## Done summary
Removed Supabase runtime generation from the fresh self-host CLI path and replaced it with Postgres + Better Auth env, compose, migration, and smoke-script behavior. Auth-only self-host now keeps sandbox providers disabled until configured, verifies Better Auth bootstrap/install-status paths, and refuses in-place rewrites of legacy Supabase instances.
## Evidence
- Commits: 927ce6e3aefd15ba1edbd555c2a130d6b68c8b81, d08f75a, 964cb94, 07db4e3
- Tests: source ~/.nvm/nvm.sh && nvm exec 22.23.1 pnpm --filter @kortix/cli typecheck, source ~/.nvm/nvm.sh && nvm exec 22.23.1 pnpm --filter @kortix/cli test, source ~/.nvm/nvm.sh && nvm exec 22.23.1 pnpm --filter @kortix/db test, source ~/.nvm/nvm.sh && nvm exec 22.23.1 pnpm --filter Kortix-Computer-Frontend lint (passes with pre-existing warnings), bash -n apps/cli/scripts/self-host-e2e/run.sh && bash -n apps/cli/scripts/self-host-e2e/schema-check.sh, generated fresh self-host config with temporary HOME and ran docker compose config; scanned generated .env and compose for legacy Supabase runtime strings, Codex impl-review verdict: SHIP, Environment boundary: pnpm --filter kortix-api test requires DOTENV_PRIVATE_KEY/dotenvx private env; auth-only docker smoke was blocked earlier by local Next image build heap OOM before containers started
- PRs: