---
title: Align Better Auth CORS and Drizzle snapshots
date: "2026-07-08"
track: bug
category: integration
module: apps/api/src/index.ts
tags: [better-auth, cors, drizzle]
problem_type: integration
symptoms: Better Auth trusted origins and Drizzle metadata were not aligned with runtime/migration changes
root_cause: "Trusted origins were only wired into Better Auth, and the migration was added without matching Drizzle snapshot metadata"
resolution_type: fix
related_to: [bug/integration/enforce-auth-provider-contracts-not-2026-07-08]
---

## Problem
Implementation review found that the Better Auth runtime validated trusted origins but API CORS did not allow those same origins, so credentialed browser auth could fail in fresh self-host. It also found that adding `better_auth` to Drizzle ownership without a matching snapshot would leave future schema generation prone to drift.

## What Didn't Work
The initial implementation wired Better Auth runtime and migrations but treated `BETTER_AUTH_TRUSTED_ORIGINS` as Better Auth-only config and relied on a repo-owned SQL migration without updating Drizzle metadata.

## Solution
`apps/api/src/index.ts` now merges parsed Better Auth trusted origins into credentialed CORS via `apps/api/src/shared/cors-origins.ts`, and `packages/db/drizzle/meta/20260708160000000_snapshot.json` records the `better_auth` schema introduced by `packages/db/migrations/20260708160000000_better_auth_schema.sql`.

## Prevention
For provider-owned auth changes, verify browser CORS allowlists consume the same trusted-origin env as the auth runtime. For Drizzle-managed schemas, commit snapshot metadata alongside repo-owned migrations and run a generation sanity check.
