---
title: Keep preview credentials out of generic token fallback
date: "2026-07-08"
track: bug
category: integration
module: apps/api/src/middleware/auth.ts
tags: [better-auth, preview-auth, middleware]
problem_type: integration
symptoms: Expired preview cookie was treated as a generic Kortix token and route errors became 401s
root_cause: Opaque preview credential and Better Auth verifier scopes were too broad
resolution_type: fix
related_to: [bug/integration/align-better-auth-cors-and-drizzle-2026-07-08, bug/integration/enforce-auth-provider-contracts-not-2026-07-08, bug/integration/skip-supabase-only-bootstrap-statements-2026-07-08]
---

## Problem
Review found two auth edge cases in the Better Auth API middleware: invalid `kortix_preview_` cookies could fall through to generic Kortix API-key validation, and Better Auth verification wrapped `await next()`, converting downstream route errors into 401 auth failures.

## What Didn't Work
Treating the opaque preview credential as just another token prefix was too broad because it also matched the generic `kortix_` token class. Keeping route execution inside the verifier catch also blurred authentication failures with handler failures.

## Solution
In `apps/api/src/middleware/auth.ts:451`, handle `PREVIEW_CREDENTIAL_PREFIX` as a first-class preview credential and refresh from Better Auth before generic token validation. In `apps/api/src/middleware/auth.ts:783`, limit the Better Auth try/catch to `resolveBetterAuthHumanPrincipal`; route execution now happens after verification and propagates normally.

## Prevention
Add regression tests for expired preview credential refresh and downstream route-error propagation in `apps/api/src/__tests__/unit-better-auth-middleware.test.ts` whenever auth middleware wraps request execution.
