---
title: Keep self-host docs copyable from their documented context
date: "2026-07-08"
track: bug
category: integration
module: tests/.env.example
tags: [docs, auth, self-host]
problem_type: integration
symptoms: Better Auth examples pointed at Supabase-backed dev and CLI smoke paths used the wrong cwd
root_cause: Copyable docs were not checked against provider topology and working directory
resolution_type: fix
related_to: [bug/integration/do-not-fallback-to-providers-disabled-2026-07-08, bug/integration/enforce-auth-provider-contracts-not-2026-07-08, bug/integration/handle-better-auth-cookie-mode-fallback-2026-07-08, bug/integration/preserve-auth-only-and-legacy-self-host-2026-07-08, bug/integration/serialize-better-auth-owner-bootstrap-2026-07-08, bug/integration/skip-supabase-only-bootstrap-statements-2026-07-08]
---

## Problem
The implementation docs updated Better Auth self-host defaults but left example commands and environment targets that contradicted the documented runtime contract. `tests/.env.example` paired `KE2E_AUTH_PROVIDER=better_auth` with the hosted dev API, which remains Supabase-backed until cutover, and `apps/cli/README.md` showed repo-root smoke script paths inside an `apps/cli` cwd README.

## What Didn't Work
Treating docs/env examples as descriptive text missed that operators copy these values directly. Provider defaults and command paths need to be executable from the location where they are documented.

## Solution
Pair Better Auth test defaults with local fresh self-host URLs in `tests/.env.example`, explicitly document hosted dev as `KE2E_AUTH_PROVIDER=supabase`, and change CLI smoke commands in `apps/cli/README.md` to `bash scripts/self-host-e2e/...` for the documented cwd.

## Prevention
For self-host docs, review every copyable env value and shell command as an executable contract: provider mode must match target topology, and relative paths must match the document's working directory.
