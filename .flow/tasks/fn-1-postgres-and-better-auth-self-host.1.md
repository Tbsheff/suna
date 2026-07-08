---
satisfies: [R2, R4, R10, R12, R13, R17]
---

## Description
Define the provider-neutral auth/principal contract before swapping providers. The goal is to make API code reason about principal types instead of Supabase implementation details, while preserving the existing behavior of PATs, service accounts, sandbox tokens, Kortix API keys, preview cookies, and future Better Auth human sessions.

**Size:** M
**Files:** `apps/api/src/middleware/auth.ts`, `apps/api/src/shared/jwt-verify.ts`, `apps/api/src/shared/supabase.ts`, `apps/api/src/config.ts`, `packages/sdk/src/platform/api-client.ts`, new API auth facade module(s), relevant API auth tests.

## Approach
- Introduce a small internal principal/auth facade with explicit principal types for human session, PAT, service account, sandbox session, Kortix API key, preview session, and internal service paths.
- Keep `apiKeyAuth`, `supabaseAuth`, and `combinedAuth` exported initially if route churn would be risky, but route their human-session branch through provider-neutral helpers.
- Define the new env contract for Better Auth URL, secret, trusted origins, cookie/security mode, exposed headers, auth-provider mode, and bearer/JWT support without removing Supabase envs yet.
- Lock Better Auth user IDs to UUID-compatible values, or stop and plan a schema-wide ID migration before cutover.
- Produce a downstream context-field map for each principal type, including `userId`, `userEmail`, `accountId`, `authType`, `sessionId`, `sessionIat`, `mfaAal`, `iamTokenId`, `agentGrant`, Sentry user, and request-context fields.
- Define the browser API auth contract before implementation: cookie credentials, short-lived bearer/JWT, or both, including exact behavior for `authenticatedFetch` when no bearer token is present.
- Define the preview credential mint/refresh contract for `/v1/p/auth`, preview iframes, subdomain preview, and WebSocket upgrades so preview access does not depend on removed Supabase bearer tokens.

## Investigation targets
**Required**
- `apps/api/src/middleware/auth.ts:41` — current middleware split and token extraction behavior.
- `apps/api/src/shared/jwt-verify.ts:40` — Supabase JWKS verifier to replace or wrap.
- `apps/api/src/config.ts:64` — current required env schema.
- `apps/api/src/sandbox-proxy/preview-auth.ts:1` — non-Hono preview auth mirror that must stay in sync.
- `packages/sdk/src/platform/api-client.ts:85` — current bearer-token request seam.
- `apps/api/src/shared/auth-audit.ts` — existing login success/failure audit semantics.

**Optional**
- `tests/src/flows/security-backlog.flow.ts` — forged/expired JWT expectations.
- `tests/spec/end-to-end.md:16` — current auth principal taxonomy.

## Key context
Better Auth Bearer and JWT plugins solve different jobs. Bearer is for API requests that cannot use cookies; JWT/JWKS is for service interoperability. Do not collapse PATs, service accounts, and human sessions into one token class.

## Acceptance
- [ ] A principal/auth facade exists with documented principal types and no route behavior change required yet.
- [ ] Startup config accepts the future Better Auth env contract while keeping legacy Supabase config available for transition.
- [ ] Auth-provider/deployment mode is specified so fresh self-host can use Better Auth without changing managed/dev legacy Supabase runtimes.
- [ ] Existing PAT, service account, sandbox token, Kortix API key, and preview token branches remain distinct in tests or documented test targets.
- [ ] Human-session verification can be implemented by either Supabase or Better Auth without downstream routes importing provider-specific clients directly.
- [ ] Better Auth user IDs are required to be UUID-compatible, or the task records a blocking ID-migration requirement.
- [ ] A context-field matrix maps each principal type to downstream fields including MFA/AAL and session lifetime fields.
- [ ] Browser API auth behavior is decided for cookies vs short-lived bearer/JWT, including CORS and `authenticatedFetch` implications.
- [ ] Preview auth credential mint/refresh behavior is specified separately from normal app API auth.

## Done summary
Defined the provider-neutral auth principal contract and Better Auth/Supabase env boundary for the self-host migration. Existing Supabase middleware behavior remains intact while human-session success paths now go through the principal facade, and the contract records UUID user IDs, context-field mapping, browser API auth behavior, and preview credential expectations.
## Evidence
- Commits: 7458538, 7805e0682bd64c71d019f81ee0e5ac49bcefbb7a
- Tests: source ~/.nvm/nvm.sh && nvm use 22.22.0 && pnpm --filter kortix-api typecheck, bun test apps/api/src/__tests__/unit-auth-principal-contract.test.ts, env -i ... KORTIX_AUTH_PROVIDER=better_auth KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host ... bun -e import config smoke, env -i ... KORTIX_AUTH_PROVIDER=supabase KORTIX_AUTH_DEPLOYMENT_MODE=dev ... bun -e import config smoke, env -i ... KORTIX_AUTH_PROVIDER=better_auth KORTIX_AUTH_DEPLOYMENT_MODE=dev ... bun -e import config smoke (expected failure), git diff --check
- PRs: