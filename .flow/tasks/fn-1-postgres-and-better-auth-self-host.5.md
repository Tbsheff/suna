---
satisfies: [R5, R10]
---

## Description
Replace first-owner setup with Better Auth admin/user creation and preserve Kortix personal account bootstrap semantics. The setup flow must stay idempotent and safe for fresh self-host installs and migration-adjacent partial states.

**Size:** M
**Files:** `apps/api/src/setup/index.ts`, `apps/api/src/accounts/core/bootstrap-personal-account.ts`, `apps/api/src/shared/resolve-account.ts`, `apps/web/src/app/(auth)/setup/*`, setup tests.

## Approach
- Replace Supabase admin `listUsers`/`createUser` calls with Better Auth admin/server APIs.
- Reuse `bootstrapPersonalAccount` so `accountId === userId`, owner membership, and setup state remain consistent.
- Require Better Auth-created user IDs to pass `isUuidCompatibleUserId` from `apps/api/src/auth/principal.ts` before using them as account IDs.
- Define idempotency truth across both Better Auth users and Kortix account/member state, not only one side.
- Handle partial states explicitly: user-created/account-missing, account-created/user-missing, duplicate owner email, and migrated-user-present.
- Return clear errors for missing auth runtime, duplicate owner, and partial account bootstrap failure.

## Investigation targets
**Required**
- `apps/api/src/setup/index.ts:223` — existing bootstrap-owner route.
- `apps/api/src/accounts/core/bootstrap-personal-account.ts:16` — personal account bootstrap invariant.
- `apps/api/src/shared/resolve-account.ts:117` — first-time account resolution behavior.
- `apps/web/src/app/(auth)/setup` — setup UI/server-action flow.

**Optional**
- `tests/e2e/specs/04-auth-flow.spec.ts` — existing auth/bootstrap E2E expectations.

## Key context
The owner bootstrap route is public by design only while setup is incomplete. Preserve that gate carefully when swapping auth providers.

<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.1 used `isUuidCompatibleUserId` / `UUID_COMPATIBLE_USER_ID_PATTERN` for Better Auth IDs, not an unspecified UUID check. -->
<!-- Updated by plan-sync: fn-1-postgres-and-better-auth-self-host.2 enabled Better Auth's Admin plugin in `getBetterAuthRuntime()` and stores users in the Drizzle `betterAuthUser` table with UUID primary keys; owner bootstrap should consume that runtime/schema instead of introducing a separate user store. -->

## Acceptance
- [ ] Fresh self-host can create the first owner without Supabase admin APIs.
- [ ] A created owner has a UUID-compatible user ID, can sign in through Better Auth, and resolves to a Kortix account/member.
- [ ] Re-running owner bootstrap after an owner exists returns a conflict or no-op without duplicate users/accounts.
- [ ] Bootstrap gates on both Better Auth users and Kortix account/member state.
- [ ] Partial bootstrap failure is observable and recoverable without manual DB surgery for normal cases.

## Done summary
Moved fresh self-host owner bootstrap to Better Auth Admin while preserving legacy Supabase bootstrap outside Better Auth mode. Added guarded partial-state recovery, Kortix personal owner/member verification, UUID-compatible owner constraints, and focused unit coverage for setup safety.
## Evidence
- Commits: 069e227, 195266a, 7251d32168ecfd7dbba8e7d142d58739a8f01242
- Tests: cd apps/api && bun run typecheck, cd apps/api && bun test src/__tests__/unit-setup-bootstrap-owner.test.ts, ./node_modules/.bin/biome check apps/api/src/accounts/core/bootstrap-personal-account.ts apps/api/src/__tests__/unit-setup-bootstrap-owner.test.ts
- PRs: