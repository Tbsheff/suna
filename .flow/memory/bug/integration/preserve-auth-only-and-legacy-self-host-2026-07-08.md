---
title: Preserve auth-only and legacy self-host boundaries
date: "2026-07-08"
track: bug
category: integration
module: apps/cli/src/commands/self-host.ts
tags: [self-host, better-auth, cli, legacy-supabase]
problem_type: integration
symptoms: Auth-only fresh self-host still prompted for integrations and legacy Supabase instances could be rewritten
root_cause: Passive lifecycle checks and init/update guards still assumed the old Supabase all-integrations topology
resolution_type: fix
related_to: [bug/integration/align-better-auth-cors-and-drizzle-2026-07-08, bug/integration/do-not-fallback-to-providers-disabled-2026-07-08, bug/integration/enforce-auth-provider-contracts-not-2026-07-08, bug/integration/handle-better-auth-cookie-mode-fallback-2026-07-08, bug/integration/keep-preview-credentials-out-of-generic-2026-07-08, bug/integration/serialize-better-auth-owner-bootstrap-2026-07-08, bug/integration/skip-supabase-only-bootstrap-statements-2026-07-08]
---

## Problem
Implementation review found that the fresh Better Auth self-host CLI still behaved like the old all-integrations path: auth-only installs could be pulled back into the integration wizard, and legacy Supabase instances could be rewritten onto the new Postgres service layout.

## What Didn't Work
The first pass changed generated env/compose output but left passive lifecycle checks treating missing Daytona or managed Git as setup blockers, and it allowed existing Supabase self-host state to flow through the fresh generator.

## Solution
In apps/cli/src/commands/self-host.ts, keep ALLOWED_SANDBOX_PROVIDERS=none as an auth-only mode unless self-host configure supplies a Daytona key, honor KORTIX_SELF_HOST_INTEGRATIONS_REVIEWED before forcing prompts, and refuse mutating commands when legacy Supabase env keys or compose services are detected. The generator test now covers legacy rewrite refusal in apps/cli/src/__tests__/self-host.test.ts.

## Prevention
When replacing runtime topology, test both the fresh generated config and the update path for existing legacy instances, then run impl-review before marking the Flow task done.
