---
satisfies: [R1, R2, R10, R11, R15, R16, R17]
---

## Description
Add the Better Auth server runtime and database schema/migration path in parallel with the existing Supabase path. This task proves Better Auth can run against the repo's Postgres model and that a fresh Postgres bootstrap no longer waits on Supabase GoTrue-created `auth.users`.

**Size:** M
**Files:** `apps/api/package.json`, `packages/db/package.json`, `packages/db/src/*`, `packages/db/drizzle/*`, `packages/db/scripts/migrate.ts`, `packages/db/scripts/test-prereqs.sql`, `apps/api/src/auth/*`, `apps/api/src/index.ts`, `apps/api/src/config.ts`.

## Approach
- Add Better Auth core plus the v1 plugin set: Admin, Bearer, and JWT/JWKS only when needed for API interoperability.
- Prefer a Drizzle-owned schema/migration flow that fits `packages/db`; Better Auth tables should live in a dedicated `better_auth` schema unless an adapter limitation is documented. If using the direct PostgreSQL adapter for an initial spike, record why and configure equivalent pool, timeout, and connection-budget limits.
- Ensure Better Auth user IDs pass `isUuidCompatibleUserId` / `UUID_COMPATIBLE_USER_ID_PATTERN` from `apps/api/src/auth/principal.ts` before they are used with existing Kortix UUID columns and the `accountId === userId` convention.
- Rewrite or split the migration bootstrap so the fresh Better Auth/Postgres path does not wait for GoTrue-created `auth.users`.
- Consume the existing `KORTIX_AUTH_PROVIDER` / `KORTIX_AUTH_DEPLOYMENT_MODE` config boundary: Better Auth is valid only for `fresh_self_host`, and legacy/dev/managed Supabase modes must keep their existing validation.
- Ensure auth-only self-host mode can start without Daytona credentials by disabling sandbox providers or making sandbox provider validation non-fatal in that mode.
- Inventory bootstrap/migration dependencies on `auth`, `storage`, `basejump`, Supabase roles, JWT claims, `auth.uid()`, and `auth.role()`; remove/replace them or label intentional compatibility shims.
- Mount Better Auth Hono routes under the API with CORS registered before auth routes and with explicit allowed origins/credentials/header exposure.
- Keep API entrypoint observability imports first.

## Investigation targets
**Required**
- `packages/db/src/client.ts:67` — existing `createDb` and operational DB defaults.
- `packages/db/drizzle.config.ts:3` — current Drizzle schema ownership boundary.
- `packages/db/scripts/migrate.ts:110` — bootstrap waits for `auth.users` today.
- `packages/db/drizzle/0000_bootstrap.sql:11` — bootstrap Supabase auth/storage/roles assumption.
- `packages/db/scripts/test-prereqs.sql:15` — test Supabase/basejump/auth stubs.
- `apps/api/src/index.ts:1` — observability import ordering requirement.
- `apps/api/src/auth/index.ts:1` — current auth router surface.

**Optional**
- Better Auth PostgreSQL/Drizzle/Hono/JWT/Bearer/Admin docs from the spec references.
- `packages/db/MIGRATIONS.md` — migration process conventions.

## Key context
Better Auth's direct migrate flow differs by adapter. For Drizzle, plan for generated schema and repo-owned migrations, not runtime auto-migration. Hono cookie auth needs explicit CORS credentials and trusted origins.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 shipped `apps/api/src/auth/principal.ts` helpers and `KORTIX_AUTH_PROVIDER` / `KORTIX_AUTH_DEPLOYMENT_MODE` gating, not an unnamed future config boundary. -->

## Acceptance
- [ ] Better Auth server config can initialize against Postgres with required secrets/origins validated.
- [ ] Better Auth tables use the documented schema namespace consistently in schema, migrations, and smoke tests.
- [ ] Better Auth routes are mounted without disturbing observability import ordering.
- [ ] Database schema/migration ownership is explicit and checked into the repo migration path.
- [ ] A smoke test or script can create/read a UUID-compatible Better Auth user/session in the test database.
- [ ] Fresh bootstrap no longer blocks on GoTrue-created `auth.users`.
- [ ] Better Auth `fresh_self_host` mode does not fatal-validate `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` at API startup, while unsupported Better Auth deployment modes fail clearly.
- [ ] Legacy Supabase-backed `dev`, `managed`, and `legacy_self_host` modes still validate and use Supabase config until explicitly cut over.
- [ ] Auth-only self-host mode can start API without Daytona credentials, with sandbox-dependent features unavailable rather than fatal.
- [ ] Supabase/basejump/storage/auth-role migration assumptions are inventoried and either replaced or intentionally shimmed.
- [ ] Better Auth DB access reuses repo operational DB conventions or documents equivalent pool/timeout/connection-budget controls.

## Done summary
Added the Better Auth fresh self-host runtime, repo-owned better_auth schema/migration path, and fresh bootstrap shims so normal Postgres no longer waits on GoTrue. Hardened provider/deployment config, CORS origins, auth-only sandbox-provider handling, Better Auth secret validation, and optional Supabase bootstrap filtering while preserving legacy Supabase validation paths.
## Evidence
- Commits: 42712681cdda64326a6d8107306b8fc3d79e7e47, bb66bdd6ca5876430e0351c4e7951f0ed6d1b001, a74e3d2d6dcacceea1fbee024a3eacf0d710a2d0, 04a1c7716240de57f356cca9aaf7a58121f71b4f, 89265fc8b68c1769a66ad72b2355d2f10f0503e2, 33e93047dd34751402d8f3a32b6df2e9c4a92389, f625d47e47461e437b292f5261ea79e500bd9a1a, b0eb7cbf6761a01cad35b10fabd9a9348db16974
- Tests: source $HOME/.nvm/nvm.sh && nvm use 22 >/dev/null && pnpm --filter @kortix/db test, source $HOME/.nvm/nvm.sh && nvm use 22 >/dev/null && cd apps/api && bun test src/__tests__/unit-auth-config-boundary.test.ts src/projects/lib/sessions.provider.test.ts src/__tests__/unit-cors-origins.test.ts src/__tests__/unit-auth-principal-contract.test.ts, source $HOME/.nvm/nvm.sh && nvm use 22 >/dev/null && pnpm --filter kortix-api typecheck, source $HOME/.nvm/nvm.sh && nvm use 22 >/dev/null && pnpm --filter Kortix-Computer-Frontend lint, source $HOME/.nvm/nvm.sh && nvm use 22 >/dev/null && pnpm --filter @kortix/cli test
- PRs: