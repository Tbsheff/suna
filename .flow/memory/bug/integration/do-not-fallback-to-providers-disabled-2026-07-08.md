---
title: Do not fallback to providers disabled for auth-only mode
date: "2026-07-08"
track: bug
category: integration
module: apps/api/src/projects/lib/sessions.ts
tags: [auth, self-host, sandbox-providers]
problem_type: integration
symptoms: Auth-only mode disabled providers but session creation still selected Daytona
root_cause: Provider fallback assumed at least one sandbox provider was enabled
resolution_type: fix
related_to: [bug/integration/enforce-auth-provider-contracts-not-2026-07-08]
---

## Problem
Implementation review found that auth-only self-host startup could disable sandbox providers, but session creation still fell through to provider selection and could manufacture Daytona as a default instead of returning a clear unavailable response.

## What Didn't Work
The first pass made missing Daytona credentials non-fatal for Better Auth fresh self-host mode but left provider fallback logic assuming at least one provider could always be selected.

## Solution
apps/api/src/projects/lib/provider-precedence.ts now returns an unavailable state when no providers are enabled, apps/api/src/platform/services/provider-balancer.ts refuses to select a provider from an empty enabled set, and apps/api/src/projects/lib/sessions.ts returns a 503 SANDBOX_PROVIDERS_UNAVAILABLE response before provisioning begins.

## Prevention
When config introduces a disabled/none mode, trace both startup validation and runtime fallback helpers; add negative tests for empty enabled sets and explicitly disabled requested providers.
