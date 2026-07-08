---
title: Serialize Better Auth owner bootstrap recovery
date: "2026-07-08"
track: bug
category: integration
module: apps/api/src/setup/index.ts
tags: [better-auth, self-host, bootstrap]
problem_type: integration
symptoms: Public owner bootstrap could promote arbitrary auth users or race duplicate owners
root_cause: First-owner state was checked outside a serialized critical section and lacked a bootstrap-created marker
resolution_type: fix
related_to: [bug/integration/align-better-auth-cors-and-drizzle-2026-07-08, bug/integration/do-not-fallback-to-providers-disabled-2026-07-08, bug/integration/enforce-auth-provider-contracts-not-2026-07-08, bug/integration/handle-better-auth-cookie-mode-fallback-2026-07-08, bug/integration/keep-preview-credentials-out-of-generic-2026-07-08, bug/integration/skip-supabase-only-bootstrap-statements-2026-07-08]
---

## Problem
Codex impl-review found that the public Better Auth owner bootstrap could recover unsafe partial states: a pre-existing Better Auth user row could be promoted into the first Kortix owner, and concurrent bootstrap requests could race to create multiple candidate owners.

## What Didn't Work
The initial implementation checked Better Auth and Kortix owner state before creating the owner, but it did not serialize the first-owner critical section or distinguish a bootstrap-created Better Auth admin from an arbitrary existing user.

## Solution
`apps/api/src/setup/index.ts:216` creates owner users through Better Auth Admin with role `admin`, `apps/api/src/setup/index.ts:270` wraps first-owner setup in a Postgres advisory transaction lock, and `apps/api/src/setup/index.ts:423` rejects recovery for existing non-admin Better Auth users. Tests in `apps/api/src/__tests__/unit-setup-bootstrap-owner.test.ts` cover the admin recovery marker and transaction path.

## Prevention
First-owner public setup flows should re-read state inside a transaction-level lock and require an explicit bootstrap marker before recovering existing auth rows into privileged local ownership.
