---
title: "Enforce auth provider contracts, not just document them"
date: "2026-07-08"
track: bug
category: integration
module: apps/api/src/auth/principal.ts
tags: [auth, better-auth, config]
problem_type: integration
symptoms: Better Auth mode and UUID contracts were documented but not enforced
root_cause: Contract helpers and config validation allowed unsupported runtime states
resolution_type: fix
---

## Problem
Implementation review found the auth-provider contract was documented but not fully enforced: Better Auth could be selected outside fresh_self_host mode, and the Better Auth human principal factory accepted non-UUID user IDs despite the schema contract.

## What Didn't Work
The first pass treated unsupported Better Auth deployment modes as a warning and exposed an isUuidCompatibleUserId helper without enforcing it in createHumanSessionPrincipal.

## Solution
apps/api/src/config.ts:512 now records unsupported Better Auth deployment modes as fatal errors, preserving managed/dev/legacy Supabase modes. apps/api/src/auth/principal.ts:137 now rejects non-UUID Better Auth user IDs at principal construction time.

## Prevention
For provider migrations, contract constants should be backed by startup validation and factory/runtime enforcement, with negative unit tests for unsupported provider/mode combinations and invalid identity formats.
