---
satisfies: [R3, R4, R7, R12, R13, R14, R16]
---

## Description
Replace Supabase-coupled test fixtures, auth helpers, and self-host E2E checks with Better Auth equivalents. Verification should prove the fresh self-host path, the browser API auth contract, the preview credential flow, and the auth middleware token taxonomy.

**Size:** M
**Files:** `tests/src/fixtures/supabase.ts`, `tests/src/fixtures/principals.ts`, `tests/src/core/env.ts`, `tests/e2e/helpers/session-auth.ts`, `apps/cli/scripts/self-host-e2e/run.sh`, `apps/cli/scripts/self-host-e2e/schema-check.sh`, `tests/e2e/specs/*auth*`.

## Approach
- Replace Supabase admin user creation/password grant fixtures with Better Auth admin/test helpers; backend-side helpers should use the server Better Auth runtime `api.createUser` shape, not client-only admin APIs.
- Update env fixture names from `KE2E_SUPABASE_*` to provider-neutral or Better Auth-specific names.
- Treat the CLI self-host smoke scripts as already converted by task 6: `apps/cli/scripts/self-host-e2e/run.sh --auth-only` and `schema-check.sh` now verify `/v1/setup/install-status`, `/v1/setup/bootstrap-owner`, Better Auth cookie sign-in, `/v1/accounts`, and `/v1/projects`. Extend or harden those checks as needed; do not reintroduce `/auth/v1/health` or `/auth/v1/token`.
- Cover the task 5 owner bootstrap route behavior: fresh Better Auth owner creation calls `runtime.api.createUser` with `role: "admin"`, partial recovery can pass `data.id` when a Kortix personal owner already exists, and non-admin pre-existing Better Auth users are rejected for public setup recovery.
- Assert concurrent/repeated owner bootstrap remains serialized/idempotent enough to avoid duplicate Better Auth users or duplicate Kortix personal owners.
- Extend the task 3 middleware/preview-auth unit coverage for `AUTH_PRINCIPAL_KINDS`: Better Auth human cookie/session or short-lived bearer, PAT, service account, sandbox token, Kortix API key, signed opaque preview session, invalid token, and predictable legacy Supabase JWT rejection in fresh self-host mode.
- Test `authenticatedFetch` under the cookie-first `BROWSER_API_AUTH_CONTRACT`, including that Better Auth cookie mode does not synthesize a pre-request 401 merely because no bearer token exists.
- Test the actual task 4 SDK/web seam: compatibility helpers still expose `getSupabaseAccessToken*` / `getAuthToken*`, but fresh Better Auth mode returns no human bearer token and sets `platformConfig().browserAuthMode === "cookie"` so SDK/API fetches use `credentials: include`.
- Test preview credential mint/refresh against the concrete task 3 implementation of `PREVIEW_AUTH_CREDENTIAL_CONTRACT`: `kortix_preview_` signed opaque credentials minted with `API_KEY_SECRET`, accepted by Hono preview auth/subdomain preview where applicable, and used by WebSocket upgrade token handling.
- Test task 4's browser preview bridge: `/v1/p/auth` accepts Better Auth cookies without an Authorization header, returns `preview_token`, appends it only for subdomain previews, and uses `credentials: include` for path-based preview cookie refresh.
- Keep terminal/SSH coverage aligned with task 4: the terminal obtains a sandbox SSH token through `backendApi.post("/sandboxes/:id/ssh/token")`; it should not depend on a long-lived Better Auth browser bearer token.
- Keep the task 6 auth-only self-host smoke path as the baseline: generated config uses `ALLOWED_SANDBOX_PROVIDERS=none`, keeps sandbox providers disabled until `kortix self-host configure` receives Daytona credentials, and exits before sandbox provisioning. Add regression coverage for sandbox-dependent endpoints returning `SANDBOX_PROVIDERS_UNAVAILABLE`/503 instead of blocking API startup.
- Preserve task 6 generator/legacy-guard coverage: fresh init generates Postgres + Better Auth env/compose with `API_KEY_SECRET`, while legacy Supabase self-host instances are refused for in-place rewrite. Tests in this task may extend that behavior but should not assume fresh init can mutate a detected legacy Supabase compose/env.
- Keep cleanup/gc helpers from deleting `auth.users` directly unless a legacy migration test intentionally owns that path.

## Investigation targets
**Required**
- `tests/src/fixtures/supabase.ts:1` — current Supabase fixture seam.
- `tests/src/fixtures/principals.ts:34` — principal synthesis through Supabase users.
- `tests/src/core/env.ts:20` — Supabase capability/env model.
- `tests/e2e/helpers/session-auth.ts:37` — E2E session helper using Supabase admin/token endpoints.
- `apps/cli/scripts/self-host-e2e/run.sh:250` — task 6 Better Auth self-host smoke checks.
- `packages/sdk/src/platform/api-client.ts:85` — API client behavior to assert.

**Optional**
- `tests/e2e/scripts/reset-self-hosted-state.sh:5` — current Supabase DB container assumptions.
- `tests/spec/end-to-end.md:16` — auth taxonomy docs to update in task 8.

## Key context
Do not only test web happy path. The API auth taxonomy is the risky surface and needs separate assertions for each token class.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 shipped `AUTH_PRINCIPAL_KINDS`, `BROWSER_API_AUTH_CONTRACT`, and `PREVIEW_AUTH_CREDENTIAL_CONTRACT`, not an unnamed/undecided test taxonomy. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.2 made provider-disabled startup non-fatal in fresh Better Auth self-host and routes no-provider session creation through `SANDBOX_PROVIDERS_UNAVAILABLE`; tests should assert that actual behavior. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.3 already added Better Auth middleware and preview-auth unit coverage plus signed `kortix_preview_` credentials, so this task extends that coverage into fixtures/E2E instead of re-specifying the old vague preview-token path. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.4 kept compatibility token helper names while switching fresh Better Auth browser/API and preview calls to cookie-first behavior with optional preview credential fallback. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.5 used server `runtime.api.createUser` with owner `role: "admin"`, `data.id` for orphan Kortix-owner recovery, advisory serialization, and explicit partial-state 409s. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.6 already converted CLI auth-only smoke scripts and generator tests to Postgres + Better Auth, with `ALLOWED_SANDBOX_PROVIDERS=none`, `API_KEY_SECRET`, Better Auth cookie login, install-status/bootstrap-owner checks, and legacy Supabase rewrite refusal. -->

## Acceptance
- [ ] Tests can synthesize and authenticate Better Auth users without Supabase admin APIs.
- [ ] Owner bootstrap tests cover complete owner state, Better Auth-user-only recovery, Kortix-owner-only recovery via `data.id`, non-admin pre-existing user rejection, mismatched partial-state rejection, and repeated/concurrent bootstrap safety.
- [ ] Self-host E2E and regression tests preserve task 6's existing owner bootstrap, Better Auth cookie login, `/v1/accounts`, and `/v1/projects` checks against the new runtime.
- [ ] Auth middleware tests cover every relevant `AUTH_PRINCIPAL_KINDS` path plus invalid and legacy Supabase-token behavior.
- [ ] Browser API calls are tested under the cookie-first `BROWSER_API_AUTH_CONTRACT`.
- [ ] Preview iframe/proxy/WebSocket paths are tested with task 4's cookie-first `/v1/p/auth` bridge and the opaque preview credential flow from `PREVIEW_AUTH_CREDENTIAL_CONTRACT`.
- [ ] Task 6's auth-only self-host smoke path remains passing without Daytona credentials, while the full E2E declares its sandbox credential requirements.
- [ ] Sandbox-dependent endpoints return the existing `SANDBOX_PROVIDERS_UNAVAILABLE`/503 unavailable error in auth-only mode instead of preventing API startup.
- [ ] Test docs/env names no longer require Supabase for fresh self-host auth runs.

## Done summary
Updated the self-host auth fixtures and E2E checks for the Better Auth fresh self-host path, preserving legacy Supabase behavior only when explicitly selected. Added coverage for owner bootstrap safety, cookie-first SDK auth, preview credentials, token taxonomy, sandbox-disabled smoke behavior, and guarded Better Auth test-user cleanup.
## Evidence
- Commits: b85785ad85b8a944f0c13a2ed2f6b91e962a4396, ae5222058c44b76799c23a2f63db7bd82cc93f8e, b371d28055e32ba786e2d41c64c002554826d4d4, 7dd2f726e0a97364de22cc4891bdd8cb46fff97a, a3d7fb85d5625e28dd1b6b0b798df9cfb7cc4ea1, 0b2fdfb6e9a182eca0ca794cb7d47b9b481007b2
- Tests: apps/api: bun test src/__tests__/unit-setup-bootstrap-owner.test.ts src/__tests__/unit-better-auth-middleware.test.ts, apps/api: bunx tsc --noEmit, packages/sdk: bun test src/platform/auth.test.ts src/platform/api-client.test.ts, packages/sdk: bunx tsc --noEmit, apps/web: bun test src/hooks/use-authenticated-preview-url.test.ts, apps/web: bunx tsc --noEmit, tests: bunx tsc --noEmit, apps/cli: bun test src/__tests__/self-host.test.ts, repo: bash -n apps/cli/scripts/self-host-e2e/run.sh, repo: git diff --check
- PRs: