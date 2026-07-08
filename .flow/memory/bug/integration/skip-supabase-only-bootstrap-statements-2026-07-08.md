---
title: Skip Supabase-only bootstrap statements in fresh self-host
date: "2026-07-08"
track: bug
category: integration
module: packages/db/scripts/migrate.ts
tags: [better-auth, self-host, migrations]
problem_type: integration
symptoms: Fresh Better Auth bootstrap could fail on normal Postgres pg_net extension
root_cause: Legacy Supabase bootstrap SQL was reused without filtering Supabase-only extension setup
resolution_type: fix
related_to: [bug/integration/align-better-auth-cors-and-drizzle-2026-07-08, bug/integration/do-not-fallback-to-providers-disabled-2026-07-08, bug/integration/enforce-auth-provider-contracts-not-2026-07-08]
---

## Problem
Implementation review found that the Better Auth fresh self-host migration path skipped waiting for Supabase GoTrue but still executed the legacy bootstrap statement `CREATE EXTENSION IF NOT EXISTS pg_net`, which can fail on normal Postgres without Supabase extensions.

## What Didn't Work
The first pass only skipped Supabase Storage bucket bootstrap failures and treated the rest of `0000_bootstrap.sql` as portable once auth/basejump shims were installed.

## Solution
packages/db/scripts/bootstrap-filter.ts now classifies `pg_net` creation as optional for `better_auth_fresh_self_host`, and packages/db/scripts/migrate.ts skips optional bootstrap statements before execution while preserving the Supabase-compatible path.

## Prevention
When reusing legacy Supabase bootstrap SQL for normal Postgres, grep for extension, schema, role, helper, and service-specific objects; add focused tests for each intentionally optional statement.
