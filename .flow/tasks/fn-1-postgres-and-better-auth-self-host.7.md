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
- Update self-host E2E checks from `/auth/v1/health` and `/auth/v1/token` to Better Auth health/session/login flow.
- Cover the task 5 owner bootstrap route behavior: fresh Better Auth owner creation calls `runtime.api.createUser` with `role: "admin"`, partial recovery can pass `data.id` when a Kortix personal owner already exists, and non-admin pre-existing Better Auth users are rejected for public setup recovery.
- Assert concurrent/repeated owner bootstrap remains serialized/idempotent enough to avoid duplicate Better Auth users or duplicate Kortix personal owners.
- Extend the task 3 middleware/preview-auth unit coverage for `AUTH_PRINCIPAL_KINDS`: Better Auth human cookie/session or short-lived bearer, PAT, service account, sandbox token, Kortix API key, signed opaque preview session, invalid token, and predictable legacy Supabase JWT rejection in fresh self-host mode.
- Test `authenticatedFetch` under the cookie-first `BROWSER_API_AUTH_CONTRACT`, including that Better Auth cookie mode does not synthesize a pre-request 401 merely because no bearer token exists.
- Test the actual task 4 SDK/web seam: compatibility helpers still expose `getSupabaseAccessToken*` / `getAuthToken*`, but fresh Better Auth mode returns no human bearer token and sets `platformConfig().browserAuthMode === "cookie"` so SDK/API fetches use `credentials: include`.
- Test preview credential mint/refresh against the concrete task 3 implementation of `PREVIEW_AUTH_CREDENTIAL_CONTRACT`: `kortix_preview_` signed opaque credentials minted with `API_KEY_SECRET`, accepted by Hono preview auth/subdomain preview where applicable, and used by WebSocket upgrade token handling.
- Test task 4's browser preview bridge: `/v1/p/auth` accepts Better Auth cookies without an Authorization header, returns `preview_token`, appends it only for subdomain previews, and uses `credentials: include` for path-based preview cookie refresh.
- Keep terminal/SSH coverage aligned with task 4: the terminal obtains a sandbox SSH token through `backendApi.post("/sandboxes/:id/ssh/token")`; it should not depend on a long-lived Better Auth browser bearer token.
- Add an auth-only self-host smoke check that does not require Daytona credentials, including proof that the API starts with `ALLOWED_SANDBOX_PROVIDERS=none` or no provider keys and that sandbox provisioning returns `SANDBOX_PROVIDERS_UNAVAILABLE`/503 instead of blocking startup. Keep the full E2E path documented for sandbox-capable environments.
- Keep cleanup/gc helpers from deleting `auth.users` directly unless a legacy migration test intentionally owns that path.

## Investigation targets
**Required**
- `tests/src/fixtures/supabase.ts:1` — current Supabase fixture seam.
- `tests/src/fixtures/principals.ts:34` — principal synthesis through Supabase users.
- `tests/src/core/env.ts:20` — Supabase capability/env model.
- `tests/e2e/helpers/session-auth.ts:37` — E2E session helper using Supabase admin/token endpoints.
- `apps/cli/scripts/self-host-e2e/run.sh:250` — self-host Supabase auth checks.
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

## Acceptance
- [ ] Tests can synthesize and authenticate Better Auth users without Supabase admin APIs.
- [ ] Owner bootstrap tests cover complete owner state, Better Auth-user-only recovery, Kortix-owner-only recovery via `data.id`, non-admin pre-existing user rejection, mismatched partial-state rejection, and repeated/concurrent bootstrap safety.
- [ ] Self-host E2E proves owner bootstrap, login, `/v1/accounts`, and `/v1/projects` against the new runtime.
- [ ] Auth middleware tests cover every relevant `AUTH_PRINCIPAL_KINDS` path plus invalid and legacy Supabase-token behavior.
- [ ] Browser API calls are tested under the cookie-first `BROWSER_API_AUTH_CONTRACT`.
- [ ] Preview iframe/proxy/WebSocket paths are tested with task 4's cookie-first `/v1/p/auth` bridge and the opaque preview credential flow from `PREVIEW_AUTH_CREDENTIAL_CONTRACT`.
- [ ] Auth-only self-host smoke passes without Daytona credentials, while the full E2E declares its sandbox credential requirements.
- [ ] Sandbox-dependent endpoints return the existing `SANDBOX_PROVIDERS_UNAVAILABLE`/503 unavailable error in auth-only mode instead of preventing API startup.
- [ ] Test docs/env names no longer require Supabase for fresh self-host auth runs.

## Done summary

_Not started._

## Evidence

_Not started._
