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
Wired API human-session verification to the Better Auth runtime for fresh self-host mode while preserving legacy Supabase-backed modes and non-human token paths. Added signed opaque preview credentials for Better Auth preview access across middleware and sandbox preview authentication, with MFA/AAL marked unavailable so MFA gates safe-deny until Better Auth MFA is implemented.
## Evidence
- Commits: 190659075349613a78fd5afefb26990b1974cf59, 172177f55b289f449d1411a9fa3c4f918d09f559, 4d0189a1f51b29c641c3c70c3688242b4e106e72
- Tests: apps/api: DATABASE_URL=postgres://user:pass@localhost:5432/kortix_test API_KEY_SECRET=test-api-key-secret-for-preview-credentials INTERNAL_KORTIX_ENV=dev FREESTYLE_API_URL=https://api.freestyle.sh RECALL_BASE_URL=https://us-west-2.recall.ai/api/v1 FRONTEND_URL=http://localhost:3000 SUPABASE_URL=http://localhost:54321 SUPABASE_SERVICE_ROLE_KEY=test-service-role TUNNEL_SIGNING_SECRET=test-tunnel-signing-secret ALLOWED_SANDBOX_PROVIDERS=none KORTIX_AUTH_PROVIDER=supabase KORTIX_AUTH_DEPLOYMENT_MODE=dev bun test src/__tests__/unit-auth-principal-contract.test.ts src/__tests__/unit-auth-config-boundary.test.ts src/__tests__/unit-preview-credential.test.ts src/__tests__/unit-better-auth-middleware.test.ts src/__tests__/unit-preview-auth.test.ts src/__tests__/unit-preview-auth-principal.test.ts src/__tests__/unit-combined-auth-sa.test.ts src/middleware/auth-sso-sync.test.ts, apps/api: DATABASE_URL=postgres://user:pass@localhost:5432/kortix_test API_KEY_SECRET=test-api-key-secret-for-preview-credentials INTERNAL_KORTIX_ENV=dev FREESTYLE_API_URL=https://api.freestyle.sh RECALL_BASE_URL=https://us-west-2.recall.ai/api/v1 FRONTEND_URL=http://localhost:3000 SUPABASE_URL=http://localhost:54321 SUPABASE_SERVICE_ROLE_KEY=test-service-role TUNNEL_SIGNING_SECRET=test-tunnel-signing-secret ALLOWED_SANDBOX_PROVIDERS=none KORTIX_AUTH_PROVIDER=supabase KORTIX_AUTH_DEPLOYMENT_MODE=dev ./node_modules/.bin/tsc --noEmit, repo: ./node_modules/.bin/biome check apps/api/src/auth/better-auth-session.ts apps/api/src/auth/preview-credential.ts apps/api/src/auth/better-auth.ts apps/api/src/middleware/auth.ts apps/api/src/sandbox-proxy/preview-auth.ts apps/api/src/sandbox-proxy/routes/auth.ts apps/api/src/shared/auth-audit.ts apps/api/src/__tests__/unit-better-auth-middleware.test.ts apps/api/src/__tests__/unit-preview-credential.test.ts apps/api/src/__tests__/unit-preview-auth-principal.test.ts apps/api/src/__tests__/unit-preview-auth.test.ts apps/api/src/__tests__/unit-combined-auth-sa.test.ts, apps/api: PATH=/Users/tylersheffield/Documents/Codex/2026-07-07/re/work/suna/node_modules/.bin:/Users/tylersheffield/.draft/bin:/Users/tylersheffield/.local/bin:/Users/tylersheffield/.elan/bin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/System/Cryptexes/App/usr/bin:/usr/bin:/bin:/usr/sbin:/sbin:/var/run/com.apple.security.cryptexd/codex.system/bootstrap/usr/local/bin:/var/run/com.apple.security.cryptexd/codex.system/bootstrap/usr/bin:/var/run/com.apple.security.cryptexd/codex.system/bootstrap/usr/appleinternal/bin:/pkg/env/global/bin:/Library/Apple/usr/bin:/Users/tylersheffield/flutter/bin:/Users/tylersheffield/superset/bin:/Users/tylersheffield/.raindrop/bin:/Users/tylersheffield/.omnara/bin:/Users/tylersheffield/.ypi:/Users/tylersheffield/.config/kaku/zsh/bin:/Users/tylersheffield/.fabro/bin:/Users/tylersheffield/.nvm/versions/node/v25.8.1/bin:/Users/tylersheffield/.codex/tmp/arg0/codex-arg0XGmg9S:/Users/tylersheffield/.cache/codex-runtimes/codex-primary-runtime/dependencies/bin:/Users/tylersheffield/.grok/bin:/Users/tylersheffield/.amp/bin:/Users/tylersheffield/Library/Android/sdk/platform-tools:/Users/tylersheffield/.factory/skills/scripts:/Users/tylersheffield/.antigravity/antigravity/bin:/Users/tylersheffield/.codeium/windsurf/bin:/Users/tylersheffield/.bun/bin:/Users/tylersheffield/bin:/Users/tylersheffield/.lmstudio/bin:/Users/tylersheffield/.opencode/bin:/Users/tylersheffield/.draft/bin:/Users/tylersheffield/.cargo/bin:/Applications/Codex.app/Contents/Resources ... bash scripts/test.sh (attempted; failed on pre-existing unrelated suite/export/test isolation issues outside this task)
- PRs: