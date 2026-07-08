---
satisfies: [R4, R8, R12, R13, R17]
---

## Description
Switch API human-session verification from Supabase-specific JWT/client calls to the provider-neutral facade and Better Auth runtime. Preserve all existing non-human token behavior and produce deliberate responses for legacy Supabase JWTs after cutover.

**Size:** M
**Files:** `apps/api/src/middleware/auth.ts`, `apps/api/src/shared/jwt-verify.ts`, `apps/api/src/shared/supabase.ts`, `apps/api/src/sandbox-proxy/preview-auth.ts`, `apps/api/src/iam/sso-sync.ts`, API auth tests.

## Approach
- Replace the human Supabase JWT branch with Better Auth session/bearer/JWT verification through `createHumanSessionPrincipal` and `applyAuthPrincipal` from `apps/api/src/auth/principal.ts` only when `KORTIX_AUTH_PROVIDER=better_auth` and `KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host`.
- Implement the browser API auth contract recorded in `BROWSER_API_AUTH_CONTRACT`: Better Auth defaults to cookie auth with `credentials: include`; short-lived bearer is only a fallback when `BETTER_AUTH_BEARER_ENABLED=true`.
- Implement or adapt the opaque preview credential mint/refresh contract recorded in `PREVIEW_AUTH_CREDENTIAL_CONTRACT` so authenticated web users can access `/v1/p/auth`, preview iframes, subdomain preview, and WebSocket upgrades without raw Supabase bearer tokens.
- Preserve PAT, service account, sandbox token, Kortix API key, query-token, and preview-cookie paths.
- Keep local and preview-proxy auth behavior aligned.
- Make legacy Supabase JWT handling explicit: either bounded dual verification during transition or predictable 401 after fresh self-host cutover.
- Map or deliberately disable every downstream context field from task 1, especially MFA/AAL and session lifetime gates.
- Disable or safely bypass Supabase-specific SSO JIT behavior unless Better Auth SSO is implemented in a later task/spec.

## Investigation targets
**Required**
- `apps/api/src/middleware/auth.ts:129` — `supabaseAuth` behavior including PAT/service account/sandbox exceptions.
- `apps/api/src/middleware/auth.ts:346` — `combinedAuth` token/cookie/query extraction behavior.
- `apps/api/src/sandbox-proxy/preview-auth.ts:1` — preview proxy auth mirror.
- `apps/api/src/iam/sso-sync.ts:37` — Supabase SSO JWT metadata parsing.
- `apps/api/src/iam/engine-v2.ts:548` — MFA/AAL enforcement dependency.
- `packages/sdk/src/platform/api-client.ts:85` — bearer request behavior to preserve or adapt.

**Optional**
- `apps/api/src/repositories/account-tokens.ts` — PAT validation behavior.
- `apps/api/src/repositories/service-accounts.ts` — service-account validation behavior.

## Key context
This is the highest-risk API task. A confused token-class branch can become either a lockout or privilege escalation. Tests should assert token classes separately rather than only happy-path login.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 used `createHumanSessionPrincipal`, `applyAuthPrincipal`, `BROWSER_API_AUTH_CONTRACT`, and `PREVIEW_AUTH_CREDENTIAL_CONTRACT` instead of a generic unnamed facade/undecided auth mode. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.2 already mounts Better Auth's runtime handler from `apps/api/src/auth/better-auth.ts` under `/v1/auth/*`; this task wires normal API middleware/session principal verification rather than remounting auth routes. -->

## Acceptance
- [ ] Better Auth human sessions/bearer tokens populate downstream context through `applyAuthPrincipal`, matching `AUTH_CONTEXT_FIELD_MATRIX` where still required.
- [ ] Legacy Supabase-backed modes continue to use the Supabase verifier until their separate cutover.
- [ ] PAT, service account, sandbox token, Kortix API key, and preview auth tests continue to pass without being routed through human-session logic.
- [ ] Legacy Supabase JWT behavior is documented in code/tests as either transition-only support or predictable rejection.
- [ ] Supabase-specific SSO/MFA branches are disabled, deferred, or adapted without broken silent fallthrough.
- [ ] Normal API routes can authenticate browser web requests according to the cookie-first `BROWSER_API_AUTH_CONTRACT`.
- [ ] Preview auth, subdomain preview, and WebSocket upgrade paths use the opaque preview credential flow from `PREVIEW_AUTH_CREDENTIAL_CONTRACT`.
- [ ] MFA/AAL/session lifetime context fields are either mapped from Better Auth or intentionally unavailable with safe-deny behavior.

## Done summary

_Not started._

## Evidence

_Not started._
