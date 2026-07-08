---
satisfies: [R3, R4, R7, R12, R13, R14, R16]
---

## Description
Replace Supabase-coupled test fixtures, auth helpers, and self-host E2E checks with Better Auth equivalents. Verification should prove the fresh self-host path, the browser API auth contract, the preview credential flow, and the auth middleware token taxonomy.

**Size:** M
**Files:** `tests/src/fixtures/supabase.ts`, `tests/src/fixtures/principals.ts`, `tests/src/core/env.ts`, `tests/e2e/helpers/session-auth.ts`, `apps/cli/scripts/self-host-e2e/run.sh`, `apps/cli/scripts/self-host-e2e/schema-check.sh`, `tests/e2e/specs/*auth*`.

## Approach
- Replace Supabase admin user creation/password grant fixtures with Better Auth admin/test helpers.
- Update env fixture names from `KE2E_SUPABASE_*` to provider-neutral or Better Auth-specific names.
- Update self-host E2E checks from `/auth/v1/health` and `/auth/v1/token` to Better Auth health/session/login flow.
- Add middleware matrix coverage for Better Auth human cookie/session or bearer, PAT, service account, sandbox token, invalid token, and legacy Supabase JWT behavior.
- Test `authenticatedFetch` under the chosen cookie/bearer contract.
- Test preview credential mint/refresh for Hono preview auth, subdomain preview where applicable, and WebSocket upgrade token handling.
- Add an auth-only self-host smoke check that does not require Daytona credentials, including proof that the API starts with sandbox provisioning disabled or unavailable. Keep the full E2E path documented for sandbox-capable environments.
- Keep cleanup/gc helpers from deleting `auth.users` directly unless a legacy migration test intentionally owns that path.

## Investigation targets
**Required**
- `tests/src/fixtures/supabase.ts:1` — current Supabase fixture seam.
- `tests/src/fixtures/principals.ts:34` — principal synthesis through Supabase users.
- `tests/src/core/env.ts:20` — Supabase capability/env model.
- `tests/e2e/helpers/session-auth.ts:37` — E2E session helper using Supabase admin/token endpoints.
- `apps/cli/scripts/self-host-e2e/run.sh:250` — self-host Supabase auth checks.
- `packages/sdk/src/platform/api-client.ts:85` — API client behavior to assert.

**Optional**
- `tests/e2e/scripts/reset-self-hosted-state.sh:5` — current Supabase DB container assumptions.
- `tests/spec/end-to-end.md:16` — auth taxonomy docs to update in task 8.

## Key context
Do not only test web happy path. The API auth taxonomy is the risky surface and needs separate assertions for each token class.

## Acceptance
- [ ] Tests can synthesize and authenticate Better Auth users without Supabase admin APIs.
- [ ] Self-host E2E proves owner bootstrap, login, `/v1/accounts`, and `/v1/projects` against the new runtime.
- [ ] Auth middleware tests cover human Better Auth, PAT, service account, sandbox/preview, invalid, and legacy Supabase-token paths.
- [ ] Browser API calls are tested under the chosen cookie/bearer auth contract.
- [ ] Preview iframe/proxy/WebSocket paths are tested with the new preview credential flow.
- [ ] Auth-only self-host smoke passes without Daytona credentials, while the full E2E declares its sandbox credential requirements.
- [ ] Sandbox-dependent endpoints return clear unavailable errors in auth-only mode instead of preventing API startup.
- [ ] Test docs/env names no longer require Supabase for fresh self-host auth runs.

## Done summary

_Not started._

## Evidence

_Not started._
