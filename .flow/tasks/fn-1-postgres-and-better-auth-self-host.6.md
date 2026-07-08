---
satisfies: [R1, R6, R11, R14, R16]
---

## Description
Update the self-host CLI generator so fresh installs use normal Postgres and Better Auth, not Supabase Auth/REST/Kong. The generated runtime should expose the new auth/env contract and continue to run migrations before the API serves traffic.

**Size:** M
**Files:** `apps/cli/src/commands/self-host.ts`, `packages/db/scripts/migrate.ts`, `apps/cli/README.md`, `apps/cli/DESIGN.md`, `apps/cli/scripts/self-host-e2e/*`, generated env/compose tests.

## Approach
- Replace `supabase-db` image/topology with a normal Postgres service or a clearly named `postgres` service.
- Remove GoTrue, PostgREST, Kong, Supabase anon/service JWT generation, and Supabase role bootstrap from new self-host compose.
- Generate the config names introduced by task 1: `KORTIX_AUTH_PROVIDER=better_auth`, `KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_TRUSTED_ORIGINS`, cookie settings, `BETTER_AUTH_EXPOSED_HEADERS`, bearer/JWT toggles, `BETTER_AUTH_BROWSER_API_AUTH_MODE`, and `BETTER_AUTH_PREVIEW_CREDENTIAL_MODE`.
- Add or preserve an auth-only self-host smoke path that stops before sandbox provisioning and does not require Daytona credentials.
- Generate auth-only mode config that disables sandbox providers or makes sandbox validation non-fatal so the API can start for auth smoke checks.
- Ensure generated frontend env exposes Better Auth/API config and does not require Supabase public URL or anon key for the shipped web bundle.
- Update migration dependencies so `kortix-migrate` waits on Postgres and the new bootstrap path rather than `auth.users` from GoTrue.
- Keep old Supabase runtime only if explicitly added as a legacy migration mode, not the default fresh install path.

## Investigation targets
**Required**
- `apps/cli/src/commands/self-host.ts:70` — current self-host env shape.
- `apps/cli/src/commands/self-host.ts:887` — generated Supabase compose topology.
- `apps/cli/src/commands/self-host.ts:1098` — Supabase roles/auth schema bootstrap.
- `apps/cli/src/commands/self-host.ts:1308` — Supabase JWT generation.
- `packages/db/scripts/migrate.ts:122` — migration dependency on `auth.users`.
- `apps/web/src/lib/env-config.ts:28` — current public Supabase env.

**Optional**
- `.github/workflows/self-host-e2e.yml` — CI self-host expectations.
- `tests/e2e/helpers/self-host.ts:38` — expected container names.

## Key context
Removing Supabase services before Better Auth setup/bootstrap/web auth works will break E2E. This task depends on runtime, API middleware, web auth, and owner bootstrap for that reason.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 shipped exact `BETTER_AUTH_*` env names and the cookie-first browser auth contract, not only a conceptual env boundary. -->

## Acceptance
- [ ] Generated compose has Postgres, API, web, migrator, and existing non-auth services but no GoTrue/PostgREST/Kong in the fresh path.
- [ ] Generated `.env` uses Better Auth and database variables instead of Supabase public/admin variables.
- [ ] DB init no longer creates Supabase-only roles or assumes GoTrue owns `auth.users`.
- [ ] Existing `kortix self-host` commands still start, stop, configure, and report status for the new service names.
- [ ] Self-host scripts expose an auth-only smoke mode for Postgres, Better Auth, owner bootstrap, login, accounts, and projects without Daytona credentials.
- [ ] Auth-only generated config starts the API with sandbox provisioning disabled or clearly unavailable, not fatal.
- [ ] Generated frontend/API env matches the cookie-first `BROWSER_API_AUTH_CONTRACT` from task 1 and any fallback implemented in task 4.

## Done summary

_Not started._

## Evidence

_Not started._
