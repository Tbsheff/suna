---
satisfies: [R8, R9, R11, R14, R15, R16, R17]
---

## Description
Update documentation, env templates, and user/operator messaging so the new self-host runtime is understandable and the deferred scope is explicit. This task should prevent stale Supabase instructions from sending implementers or operators down the wrong path.

**Size:** M
**Files:** `README.md`, `apps/cli/README.md`, `apps/cli/DESIGN.md`, `packages/db/MIGRATIONS.md`, `docs/ONBOARDING.md`, `docs/SECURITY.md`, `docs/ENTRA_SSO_SCIM_SETUP.md`, `TESTING.md`, `tests/README.md`, `tests/spec/end-to-end.md`, `tests/migration/README.md`, `apps/api/.env*`, `apps/web/.env*`, `tests/.env.example`.

## Approach
- Document the fresh self-host architecture as Postgres + Better Auth, not Supabase-local.
- List the task 1 env contract names exactly: `KORTIX_AUTH_PROVIDER`, `KORTIX_AUTH_DEPLOYMENT_MODE`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_TRUSTED_ORIGINS`, `BETTER_AUTH_COOKIE_*`, `BETTER_AUTH_EXPOSED_HEADERS`, bearer/JWT toggles, `BETTER_AUTH_BROWSER_API_AUTH_MODE`, `BETTER_AUTH_PREVIEW_CREDENTIAL_MODE`, and the existing `API_KEY_SECRET` used by task 3's signed opaque preview credentials.
- Document cutover semantics: backup first, existing sessions invalidated, password/hash/OAuth/MFA/SSO migration limitations, and rollback expectations.
- Update security docs to explain cookie/session/bearer/JWT/API-key boundaries.
- Document that fresh self-host human sessions are verified through Better Auth only in `KORTIX_AUTH_PROVIDER=better_auth` plus `KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host`; legacy Supabase-backed modes keep the Supabase verifier until their separate cutover.
- Document that `/v1/setup/bootstrap-owner` preserves the legacy Supabase admin bootstrap outside fresh Better Auth mode, while fresh Better Auth mode creates the owner through the server Better Auth runtime and requires matching Kortix personal owner/member state before install status is complete.
- Document that Better Auth preview access uses signed opaque `kortix_preview_` credentials, not raw Supabase bearer tokens, and that Better Auth MFA/AAL is unavailable until a later MFA implementation so MFA-gated actions safe-deny.
- Document the task 4 web public env seam separately from backend auth env: the browser reads `KORTIX_PUBLIC_AUTH_PROVIDER` / `KORTIX_PUBLIC_AUTH_DEPLOYMENT_MODE` (or `NEXT_PUBLIC_*`) and maps fresh Better Auth mode to SDK `browserAuthMode: "cookie"`.
- Update auth UI/operator messaging for disabled/deferred OAuth, magic link, MFA, SSO, mobile handoff limits, and storage replacement scope.
- Document that task 2 leaves intentional fresh self-host compatibility shims for `auth.users`, `auth.uid()`, `auth.role()`, `basejump.account_user`, and Supabase roles, skips Supabase-only `pg_net`, and best-effort skips absent Supabase Storage seed statements.
- Document the Better Auth table namespace as `better_auth`, and how backups/migrations should treat the repo-owned `betterAuthAdapterSchema` tables.
- Document the auth-only self-host smoke command separately from the full sandbox/Daytona E2E path.
- Document the task 6 CLI behavior exactly: fresh `kortix self-host init` generates Postgres + Better Auth env/compose, uses `API_KEY_SECRET` for signed opaque preview credentials, defaults auth-only installs to `ALLOWED_SANDBOX_PROVIDERS=none`, and only switches sandbox provisioning to Daytona after `kortix self-host configure` receives credentials.
- Document that the task 6 auth-only smoke scripts already verify `/v1/setup/install-status`, `/v1/setup/bootstrap-owner`, Better Auth cookie sign-in, `/v1/accounts`, and `/v1/projects`, while `schema-check.sh` can validate generated Postgres/migration/bootstrap behavior without sandbox provisioning.
- Document the task 6 legacy guard: CLI self-host commands refuse to rewrite detected legacy Supabase self-host instances in place, so operators must create a fresh Better Auth instance or run an explicit migration/cutover flow.
- Document common owner-bootstrap recovery states and operator action: retry with the existing owner email when the Better Auth admin user exists without the Kortix account, retry to recreate a missing Better Auth user from an orphan Kortix personal owner, and inspect manually for non-admin or mismatched partial states.
- Document auth-provider/deployment modes and which deployments still use Supabase until a separate cutover.
- Document sandbox-disabled auth-only behavior using `ALLOWED_SANDBOX_PROVIDERS=none` and the expected `SANDBOX_PROVIDERS_UNAVAILABLE`/503 errors for sandbox-dependent endpoints.
- Document the task 7 test harness behavior: fresh Better Auth fixture runs are the default, legacy Supabase fixture/admin/token paths are only used when `KE2E_AUTH_PROVIDER=supabase`, Better Auth user cleanup requires `KE2E_DATABASE_URL`/`E2E_DATABASE_URL`, and cookie sign-in may mint a Kortix PAT for API-style test credentials.
- Ensure Better Auth secrets follow existing secret-management/dotenvx policy and examples do not encourage tracked plaintext secrets.
- Add an ADR such as `docs/adr/006-postgres-better-auth-runtime.md` if the repo's ADR pattern supports it.

## Investigation targets
**Required**
- `README.md` — self-host quickstart and env model.
- `apps/cli/README.md` — CLI self-host behavior.
- `apps/cli/DESIGN.md` — CLI auth design assumptions.
- `packages/db/MIGRATIONS.md` — DB bootstrap/migration prerequisites.
- `tests/spec/end-to-end.md:16` — auth principal taxonomy.

**Optional**
- `docs/SECURITY.md` and `docs/adr/004-secret-management.md` — auth/session secret guidance.
- `docs/ENTRA_SSO_SCIM_SETUP.md` — SSO docs to mark deferred or migrate.
- `tests/migration/README.md` — vanilla Postgres prerequisite notes.

## Design context
Any visible auth/settings messaging should be terse and operational: tell users what is available, what is disabled, and what action to take. Avoid implementation details in UI copy; keep those in docs.

## Key context
Docs are part of the acceptance for the runtime migration because stale Supabase env names and setup commands will make fresh installs fail even when code is correct.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 shipped exact `BETTER_AUTH_*` env names plus `BROWSER_API_AUTH_CONTRACT` and `PREVIEW_AUTH_CREDENTIAL_CONTRACT`, not only high-level documentation topics. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.2 shipped the concrete `better_auth` schema, no-GoTrue migration bootstrap shims, CORS trusted-origin handling, and provider-unavailable auth-only behavior; docs should describe those actual names and behaviors. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.3 used fresh-self-host-only Better Auth session verification, predictable legacy Supabase JWT rejection, signed `kortix_preview_` credentials, and MFA/AAL safe-deny behavior. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.4 implemented cookie-first web/API auth through compatibility token helper names, disabled Better Auth OAuth/magic/MFA surfaces, deferred mobile handoff where unavailable, and mints preview credentials through `/v1/p/auth` using Better Auth cookies. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.5 preserved legacy Supabase owner bootstrap outside fresh Better Auth mode and added explicit Better Auth/Kortix partial-state recovery and rejection messages. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.6 shipped the fresh self-host CLI generator, auth-only smoke scripts, `API_KEY_SECRET` preview credential env, sandbox-disabled default, and legacy Supabase in-place rewrite guard. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.7 made fresh Better Auth the default test fixture path, preserved legacy Supabase only behind `KE2E_AUTH_PROVIDER=supabase`, required cleanup DB access for Better Auth test users, and mints PAT credentials from cookie sign-in when needed. -->

## Acceptance
- [ ] Self-host docs and CLI docs describe Postgres + Better Auth services, env vars, startup, and owner bootstrap.
- [ ] Owner-bootstrap docs describe fresh Better Auth runtime behavior, legacy Supabase-mode preservation, install-status completeness, and recoverable vs manual partial states.
- [ ] DB migration docs explain that fresh Better Auth self-host does not require GoTrue, while the task 2 `auth`/`basejump`/role objects are intentional compatibility shims.
- [ ] Security/testing docs use provider-neutral principal terminology from `AUTH_PRINCIPAL_KINDS` instead of “Supabase JWT” for human auth.
- [ ] OAuth, magic link, MFA, SSO, mobile handoff, and storage replacement status is documented as supported, disabled, or deferred with next-step guidance.
- [ ] Better Auth schema namespace and auth-only smoke verification are documented.
- [ ] CLI generator docs describe fresh Postgres + Better Auth compose/env, auth-only defaults, `kortix self-host configure` sandbox enablement, and legacy Supabase rewrite refusal.
- [ ] Better Auth secret generation/storage follows the existing secret-management/dotenvx policy.
- [ ] Auth-provider mode and auth-only sandbox-disabled behavior, including `ALLOWED_SANDBOX_PROVIDERS=none` and `SANDBOX_PROVIDERS_UNAVAILABLE`, are documented.
- [ ] Test docs describe Better Auth fixture defaults, explicit legacy Supabase provider mode, cleanup database requirements, and cookie-to-PAT credential behavior.

## Done summary
Updated the Better Auth/Postgres self-host documentation, env templates, ADR/security/testing guidance, and stale auth comments to reflect the implemented provider-mode runtime, cookie-first seam, auth-only sandbox default, legacy Supabase refusal behavior, test fixture defaults, and deferred OAuth/magic/MFA/mobile/storage features.
## Evidence
- Commits: 462fb81dc4d61eb768cd1515d53f968e6328235b
- Tests: git diff --check, env PATH=/Users/tylersheffield/.nvm/versions/node/v22.23.1/bin:/Users/tylersheffield/.bun/bin:$PATH pnpm --filter @kortix/db test, env PATH=/Users/tylersheffield/.nvm/versions/node/v22.23.1/bin:/Users/tylersheffield/.bun/bin:$PATH pnpm --filter @kortix/cli exec bun test src/__tests__/self-host.test.ts, env PATH=/Users/tylersheffield/.nvm/versions/node/v22.23.1/bin:/Users/tylersheffield/.bun/bin:$PATH pnpm --filter Kortix-Computer-Frontend lint
- PRs: