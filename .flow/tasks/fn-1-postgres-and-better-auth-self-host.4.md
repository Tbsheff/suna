---
satisfies: [R3, R8, R12, R17]
---

## Description
Migrate the Next web auth surface from Supabase clients/actions/providers to Better Auth while preserving or deliberately changing the existing app-facing token helper seam. Browser auth should remain cookie-first unless a short-lived bearer/JWT contract is explicitly implemented.

**Size:** M
**Files:** `apps/web/src/lib/auth-token.ts`, `packages/sdk/src/platform/api-client.ts`, `apps/web/src/features/providers/auth-provider.tsx`, `apps/web/src/app/(auth)/auth/actions.ts`, `apps/web/src/app/(auth)/auth/callback/route.ts`, `apps/web/src/lib/supabase/*`, `apps/web/src/lib/env-config.ts`, `apps/web/src/lib/public-env-server.ts`.

## Approach
- Replace Supabase browser/server clients with Better Auth client/server helpers for Better Auth self-host mode while preserving legacy Supabase behavior behind the provider/deployment boundary.
- Rename the web token helper to provider-neutral naming while keeping compatibility exports for existing call sites during migration.
- Implement the task 1 browser contract from `BROWSER_API_AUTH_CONTRACT`: Better Auth browser calls default to `credentials: include` without requiring a bearer token; short-lived bearer/JWT support is an explicit fallback path only when enabled.
- Preserve token caching/deduplication/retry behavior only where token material still exists; cookie-only Better Auth requests should not inherit the legacy "no bearer means synthesize 401 before request" behavior.
- Clear stale Supabase cookies/cache on migration or logout.
- Make OAuth, MFA, and SSO UI states explicit when those providers/plugins are out of v1 scope.
- Treat Better Auth MFA/AAL as unavailable for now: API middleware safe-denies MFA-gated actions by leaving `mfaAal` unset, so web settings/auth UI should not imply MFA is active until the later Better Auth MFA slice exists.

## Investigation targets
**Required**
- `apps/web/src/lib/auth-token.ts:54` — token getter/cache/retry seam.
- `packages/sdk/src/platform/api-client.ts:85` — current authenticated fetch bearer behavior.
- `apps/web/src/features/providers/auth-provider.tsx:30` — session/user provider state and auth event handling.
- `apps/web/src/app/(auth)/auth/actions.ts:117` — password/magic/OTP server actions.
- `apps/web/src/app/(auth)/auth/callback/route.ts:97` — callback/session exchange behavior.
- `apps/web/src/i18n/request.ts:2` — Supabase auth cookie use outside auth screens.

**Optional**
- `apps/web/src/components/GoogleSignIn.tsx` — social OAuth button behavior to disable, hide, or defer.
- `apps/web/src/lib/supabase/mfa.ts:39` — MFA UI/service behavior to disable or defer.

## Design context
Relevant UX work is mostly auth forms/settings states. Preserve existing form density and navigation patterns. Add clear, non-alarming disabled-state copy for deferred OAuth/MFA/SSO rather than leaving controls that fail at runtime.

## Key context
Better Auth's Next integration can own route handlers or the API can own Hono routes. This spec prefers API-owned auth routes for self-host consistency, but web code must still handle cookies/trusted origins correctly.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 chose the cookie-first `BROWSER_API_AUTH_CONTRACT`, not an undecided cookie-vs-bearer browser contract. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.3 used fresh-self-host-only Better Auth session verification and leaves MFA/AAL unavailable, so web UI must message/disable MFA rather than expecting AAL context. -->

## Acceptance
- [ ] Sign up, sign in, sign out, and refresh-session flows work without importing Supabase clients in Better Auth self-host mode.
- [ ] Legacy Supabase-backed web deployments remain on their existing Supabase client path until a separate cutover.
- [ ] Existing API fetch call sites work with Better Auth cookie credentials by default, with short-lived Better Auth bearer/JWT material only through an explicit enabled fallback path.
- [ ] Browser auth does not require storing long-lived bearer tokens in localStorage.
- [ ] Deferred OAuth, MFA, and SSO paths are hidden, disabled, or messaged clearly instead of calling Supabase APIs.
- [ ] Stale Supabase cookies/tokens are cleared or ignored during logout/migration.
- [ ] Generated web env no longer needs Supabase public URL/anon key for the shipped fresh self-host path.

## Done summary
Migrated the web auth/token surface for fresh self-host Better Auth while preserving legacy Supabase-backed behavior until cutover. Browser API calls are cookie-first in Better Auth mode, Supabase-only OAuth/MFA/magic-link paths are deferred, preview/terminal/mobile fallback surfaces are explicitly handled, and the SDK/web env seams understand the new auth deployment contract.
## Evidence
- Commits: 24fb79399dc885ae6257829bda1f5c6f4a6d8d02, e2efcf8bd927353febd4e629a31f52c38e2ae08e, 6bb658cae1839d5d5dac491f028a5a488f33b1b1, 988c5ceb6a3df725f8a39ceb3b54dca3f14d0395
- Tests: pnpm --config.engine-strict=false --filter @kortix/sdk exec bun test src/platform/api-client.test.ts src/platform/auth.test.ts, pnpm --config.engine-strict=false --filter Kortix-Computer-Frontend exec bun test src/lib/env-config.test.ts src/lib/api-client.test.ts src/hooks/use-authenticated-preview-url.test.ts, pnpm --config.engine-strict=false --filter @kortix/db test, pnpm --config.engine-strict=false --filter @kortix/cli test, pnpm --config.engine-strict=false --filter @kortix/sdk typecheck, pnpm --config.engine-strict=false --filter Kortix-Computer-Frontend exec tsc --noEmit, pnpm --config.engine-strict=false --filter kortix-api typecheck, pnpm --config.engine-strict=false --filter Kortix-Computer-Frontend lint, PATH="$PWD/node_modules/.bin:$PATH" pnpm --config.engine-strict=false --filter kortix-api test (blocked: missing DOTENV_PRIVATE_KEY for encrypted .env values, env validation sees encrypted placeholders), bash apps/cli/scripts/self-host-e2e/run.sh --auth-only (blocked: image build selected Node v26.3.1 while apps/web requires Node 22.x)
- PRs: