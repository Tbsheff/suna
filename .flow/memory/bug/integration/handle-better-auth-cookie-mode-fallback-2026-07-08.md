---
title: Handle Better Auth cookie-mode fallback surfaces explicitly
date: "2026-07-08"
track: bug
category: integration
module: apps/web/src/features/providers/auth-provider.tsx
tags: [better-auth, self-host, web-auth, preview]
problem_type: integration
symptoms: "Fresh Better Auth web auth had stale state, preview/terminal gaps, and mobile callback hang"
root_cause: Cookie-mode migration skipped browser surfaces that still require explicit fallback credentials or deferred handling
resolution_type: fix
related_to: [bug/integration/align-better-auth-cors-and-drizzle-2026-07-08, bug/integration/do-not-fallback-to-providers-disabled-2026-07-08, bug/integration/enforce-auth-provider-contracts-not-2026-07-08, bug/integration/keep-preview-credentials-out-of-generic-2026-07-08, bug/integration/skip-supabase-only-bootstrap-statements-2026-07-08]
---

## Problem
Codex implementation review found that the first Better Auth web migration still left cookie-mode callers waiting on nonexistent Supabase tokens, persistent auth consumers stale after password login, and browser surfaces that cannot receive cookies (subdomain previews, terminal websocket, mobile handoff) either broken or hanging.

## What Didn't Work
The initial pass treated Better Auth cookie mode as no-token for generic API fetches, but did not add explicit fallback handling for surfaces that still require a short-lived edge credential or a clear deferred path.

## Solution
Short-circuit cookie-mode token retry in apps/web/src/lib/auth-token.ts, refresh AuthProvider state via a browser auth-session-changed event in apps/web/src/features/providers/auth-provider.tsx, return and consume opaque preview credentials for subdomain preview auth in apps/api/src/sandbox-proxy/routes/auth.ts and apps/web/src/hooks/use-authenticated-preview-url.ts, use /ssh/token output for terminal websocket auth in apps/web/src/features/session/ssh-terminal.tsx, and redirect Better Auth mobile callbacks with auth_error=mobile_handoff_unavailable in apps/web/src/app/(auth)/auth/page.tsx.

## Prevention
For auth-provider migrations, audit every browser credential transport separately: generic fetch, iframe/path preview cookie, subdomain preview, websocket, mobile callback, and any long-lived provider state. Add focused tests for no-token cookie mode and explicit fallback/deferred behavior.
