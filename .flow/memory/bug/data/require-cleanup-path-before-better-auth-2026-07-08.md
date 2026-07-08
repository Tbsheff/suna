---
title: Require cleanup path before Better Auth ke2e provisioning
date: "2026-07-08"
track: bug
category: data
module: tests/src/fixtures/supabase.ts
tags: [better-auth, self-host, ke2e, cleanup]
problem_type: data
symptoms: Better Auth auth'd test runs could pass while leaking synthetic users
root_cause: Fixture provisioning did not require the DB cleanup capability before creating Better Auth users
resolution_type: fix
---

## Problem
Better Auth ke2e fixtures replaced Supabase admin deletion, but the first cleanup implementation still allowed auth'd Better Auth runs to provision users without a database cleanup path. Teardown would log the failure and the suite could still appear successful while leaving Better Auth users, personal accounts, and PATs behind.

## What Didn't Work
Returning early for Better Auth cleanup avoided Supabase admin dependencies but leaked users. Adding DB cleanup alone was not enough because runs without KE2E_DATABASE_URL could still provision users before failing in teardown.

## Solution
Delete Better Auth test users through a guarded Postgres cleanup path in tests/src/fixtures/supabase.ts and fail fast in tests/src/fixtures/world.ts before provisioning auth'd Better Auth runs when no database URL is configured.

## Prevention
For fixture migrations away from provider admin APIs, pair any new cleanup mechanism with a pre-provisioning capability check in the world/setup layer and add review coverage for teardown paths.
