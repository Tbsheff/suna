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
- Decide and implement `authenticatedFetch` behavior: either browser calls send `credentials: include` without requiring a bearer token, or the helper obtains a short-lived Better Auth bearer/JWT through a defined refresh path.
- Preserve token caching/deduplication/retry behavior only where token material still exists.
- Clear stale Supabase cookies/cache on migration or logout.
- Make OAuth, MFA, and SSO UI states explicit when those providers/plugins are out of v1 scope.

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

## Acceptance
- [ ] Sign up, sign in, sign out, and refresh-session flows work without importing Supabase clients in Better Auth self-host mode.
- [ ] Legacy Supabase-backed web deployments remain on their existing Supabase client path until a separate cutover.
- [ ] Existing API fetch call sites either work with cookie credentials or obtain short-lived Better Auth bearer/JWT material through the provider-neutral helper.
- [ ] Browser auth does not require storing long-lived bearer tokens in localStorage.
- [ ] Deferred OAuth, MFA, and SSO paths are hidden, disabled, or messaged clearly instead of calling Supabase APIs.
- [ ] Stale Supabase cookies/tokens are cleared or ignored during logout/migration.
- [ ] Generated web env no longer needs Supabase public URL/anon key for the shipped fresh self-host path.

## Done summary

_Not started._

## Evidence

_Not started._
