# fn-1-postgres-and-better-auth-self-host Postgres and Better Auth self-host runtime

## Overview
Move the self-hosted Suna/Kortix runtime off Supabase Auth, Kong, GoTrue, and PostgREST while keeping the existing Postgres/Drizzle app database and the existing product IAM model. Better Auth should own human identity, browser sessions, password login, bearer/JWT interoperability, and admin bootstrap operations for the fresh self-host MVP. Kortix remains the source of truth for accounts, account members, roles, projects, PATs, service accounts, sandbox tokens, billing, and authorization.

The first implementation target is fresh self-hosted web/API installs. Existing Supabase-backed installs are treated as a cutover/migration concern with explicit backup, re-login, and feature-support docs; preserving live sessions is not a v1 requirement. Better Auth must be gated behind an explicit auth-provider/deployment mode so managed, dev, or legacy Supabase-backed runtimes keep their existing Supabase path until they are deliberately cut over.

## Quick commands
```bash
pnpm --filter @kortix/db test
pnpm --filter @kortix/api test
pnpm --filter web lint
pnpm --filter @kortix/cli test
bash apps/cli/scripts/self-host-e2e/run.sh --auth-only
bash apps/cli/scripts/self-host-e2e/run.sh
```

## Boundaries / non-goals
- Do not replace Kortix accounts, account memberships, roles, billing, PATs, service accounts, or sandbox tokens with Better Auth Organization/API Key models in v1.
- Do not migrate mobile auth in this spec; mobile remains a follow-up once web/API contracts settle.
- Do not include social OAuth provider setup in v1; Google/GitHub/OIDC callback migration is a follow-up once password auth and session plumbing are stable.
- Do not promise Supabase MFA factor import in v1; MFA is either disabled with clear UX or migrated in a later plugin-specific spec.
- Do not promise Supabase SSO provider import in v1; SSO is either disabled with clear UX or migrated in a later plugin-specific spec.
- Do not solve Supabase Storage replacement in the core auth task; storage references are inventoried and documented as a follow-up unless they block Supabase-free self-host startup.
- Do not add runtime schema auto-mutation. Better Auth schema changes must be generated, reviewed, and applied through the repo migration process.

## Decision context
Use Better Auth as the identity/session provider because it has first-party Postgres/Drizzle, Hono, Next, Bearer, JWT, Admin, API Key, Organization, 2FA, Passkey, SSO, and OpenAPI support. For v1, use the smallest useful plugin set: core password auth, Bearer for API/SDK compatibility, JWT/JWKS only for service interoperability, and Admin for setup/bootstrap. Treat OAuth/social providers, API Key, Organization, 2FA, Passkey, and SSO as explicit later slices unless implementation proves one is required for the fresh self-host MVP.

Keep browser auth cookie-first. Better Auth's Bearer support is useful for SDK/CLI/API clients, but browser storage of long-lived bearer tokens is a security regression. Web/API implementation must pick one explicit browser API contract before cutover: either browser API calls use Better Auth cookies with `credentials: include`, or the web obtains short-lived Better Auth bearer/JWT material through a defined refreshable endpoint. The plan may support both, but it cannot leave existing `authenticatedFetch` call sites depending on a token that no longer exists.

Preserve UUID-compatible user IDs. Existing Kortix account bootstrap and database columns assume auth user IDs are UUID-compatible and often use `accountId === userId`; Better Auth user creation must emit UUIDs or the implementation must include a schema-wide ID migration before runtime cutover.

Place Better Auth tables in a dedicated `better_auth` Postgres schema unless implementation proves the chosen Better Auth adapter cannot support it. If the adapter requires `public` or another namespace, task 2 must document the constraint and task 8 must update migration/backup docs accordingly. Avoid reusing Supabase's historical `auth` schema for Better Auth tables because legacy shims and migration docs need a clean boundary.

Own Better Auth schema through `packages/db`/Drizzle migration discipline where possible, reusing `@kortix/db` and its explicit Postgres pool/timeout conventions rather than adding unrelated DB clients. If Better Auth's direct `pg.Pool` adapter is used for an initial spike, the task must record why, configure equivalent pool/timeout limits, and document connection-budget impact.

Fresh Postgres bootstrap must be solved before Supabase services are removed. The implementation must inventory `auth`, `storage`, `basejump`, Supabase roles, JWT claim helpers, `auth.users`, `auth.uid()`, and `auth.role()` dependencies in migrations/bootstrap scripts, then either remove/replace them for the fresh Better Auth path or keep deliberately named compatibility shims.

Preview auth is a separate browser/API bridge from normal app API requests. The Better Auth migration must define how an authenticated web user mints or refreshes preview credentials for `/v1/p/auth`, preview iframes, subdomain proxy, and WebSocket upgrade paths; these cannot accidentally depend on a removed Supabase bearer token.

Auth-only self-host smoke mode must also disable sandbox-provider fatal startup checks. Today missing Daytona credentials can prevent the API from starting; the auth-only path should either set sandbox providers to none or downgrade sandbox validation so sandbox-dependent endpoints return clear unavailable errors while auth/account/project smoke tests run.

```mermaid
flowchart LR
  Web[Next web app] -->|Better Auth cookies or short-lived token contract| Auth[API /v1/auth/*]
  SDK[SDK or CLI] -->|Bearer token| API[Hono API routes]
  Web -->|preview credential mint/refresh| Preview[/v1/p/auth and preview proxy]
  Auth -->|better_auth schema tables| PG[(Postgres)]
  API -->|Kortix app tables| PG
  API -->|principal resolver| IAM[Kortix IAM/account model]
  PAT[PAT/service/sandbox tokens] --> API
```

## Acceptance
- **R1:** A fresh self-host install starts with normal Postgres plus Better Auth, with no required `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, Supabase GoTrue, PostgREST, or Kong services.
- **R2:** API startup validates the new Better Auth/Postgres env contract and fails with actionable errors when required auth secrets, URLs, trusted origins, cookie settings, or database settings are missing.
- **R3:** Web users can sign up/sign in/sign out via Better Auth password auth, refresh the page, and continue making authenticated API requests across supported self-host origins.
- **R4:** Existing PAT, service account, sandbox token, Kortix API key, and preview auth behavior remains separate from human Better Auth sessions and keeps its current authorization semantics.
- **R5:** Owner bootstrap is idempotent, creates the first Better Auth user without Supabase admin APIs, and reuses the existing personal-account bootstrap path so account membership/owner setup remains consistent.
- **R6:** The self-host CLI no longer generates Supabase Auth/REST/Kong services, Supabase JWT secrets, Supabase roles, or Supabase public env vars for the new runtime.
- **R7:** Self-host and auth test fixtures create/login users through Better Auth helpers/endpoints instead of Supabase admin APIs or `/auth/v1/token`.
- **R8:** Legacy Supabase JWTs, cookies, MFA, SSO, OAuth/social login, and storage dependencies are either removed from the fresh self-host path or produce clear disabled/migration messaging with predictable 401/4xx behavior.
- **R9:** Documentation and env templates describe the new Postgres + Better Auth runtime, migration/cutover behavior, session invalidation expectations, secret-management policy, and deferred OAuth/MFA/SSO/storage/mobile scope.
- **R10:** Better Auth users are created with UUID-compatible IDs, or the implementation includes an approved schema-wide ID migration before any runtime cutover.
- **R11:** Fresh Postgres bootstrap no longer blocks on Supabase GoTrue-created `auth.users`; all `auth`, `storage`, `basejump`, role, and JWT-helper dependencies are removed, replaced, or labeled as intentional compatibility shims.
- **R12:** Browser-to-API authentication has an explicit contract covering cookies, bearer/JWT material, CORS credentials, exposed headers, trusted origins, cookie domain/SameSite/Secure settings, and `authenticatedFetch` behavior.
- **R13:** Preview auth has an explicit Better Auth-compatible credential mint/refresh path for `/v1/p/auth`, preview iframes, subdomain preview, and WebSocket upgrade flows.
- **R14:** Self-host verification includes an auth-only smoke mode that proves Postgres, Better Auth, owner bootstrap, login, `/v1/accounts`, and `/v1/projects` without requiring Daytona sandbox credentials; the full E2E documents any extra sandbox credentials.
- **R15:** Better Auth table namespace is fixed and documented, preferably `better_auth`, with migrations/tests/docs using that namespace consistently.
- **R16:** Auth-only self-host mode can start the API with sandbox provisioning disabled or provider validation non-fatal, and sandbox-dependent endpoints return clear unavailable errors.
- **R17:** Better Auth is gated by an explicit auth-provider/deployment mode so fresh self-host uses Better Auth while legacy Supabase-backed managed/dev runtimes continue using Supabase until a separate cutover.

## Early proof point
Task fn-1-postgres-and-better-auth-self-host.1 proves the fundamental approach by defining the principal/auth facade, UUID identity contract, browser API auth contract, preview credential contract, and env/schema boundary before any runtime services are removed. If that task cannot cleanly distinguish Better Auth human sessions from PATs, service accounts, sandbox tokens, preview credentials, legacy Supabase JWTs, and browser cookie/bearer flows, revisit the migration strategy before changing web or CLI behavior.

## Requirement coverage

| Req | Description | Task(s) | Gap justification |
|-----|-------------|---------|-------------------|
| R1 | Fresh self-host runs without Supabase runtime services | fn-1-postgres-and-better-auth-self-host.2, fn-1-postgres-and-better-auth-self-host.6 | — |
| R2 | New auth env contract validates clearly | fn-1-postgres-and-better-auth-self-host.1, fn-1-postgres-and-better-auth-self-host.2 | — |
| R3 | Web auth works with Better Auth | fn-1-postgres-and-better-auth-self-host.4, fn-1-postgres-and-better-auth-self-host.7 | — |
| R4 | Non-human token behavior is preserved | fn-1-postgres-and-better-auth-self-host.1, fn-1-postgres-and-better-auth-self-host.3, fn-1-postgres-and-better-auth-self-host.7 | — |
| R5 | Owner bootstrap uses Better Auth and account bootstrap | fn-1-postgres-and-better-auth-self-host.5 | — |
| R6 | CLI compose/env removes Supabase runtime | fn-1-postgres-and-better-auth-self-host.6 | — |
| R7 | Tests no longer depend on Supabase admin/token endpoints | fn-1-postgres-and-better-auth-self-host.7 | — |
| R8 | Legacy/deferred features behave deliberately | fn-1-postgres-and-better-auth-self-host.3, fn-1-postgres-and-better-auth-self-host.4, fn-1-postgres-and-better-auth-self-host.8 | — |
| R9 | Docs/env templates describe the new runtime | fn-1-postgres-and-better-auth-self-host.8 | — |
| R10 | User IDs remain UUID-compatible | fn-1-postgres-and-better-auth-self-host.1, fn-1-postgres-and-better-auth-self-host.2, fn-1-postgres-and-better-auth-self-host.5 | — |
| R11 | Fresh Postgres bootstrap removes or labels Supabase assumptions | fn-1-postgres-and-better-auth-self-host.2, fn-1-postgres-and-better-auth-self-host.6, fn-1-postgres-and-better-auth-self-host.8 | — |
| R12 | Browser API auth contract is explicit and implemented | fn-1-postgres-and-better-auth-self-host.1, fn-1-postgres-and-better-auth-self-host.3, fn-1-postgres-and-better-auth-self-host.4, fn-1-postgres-and-better-auth-self-host.7 | — |
| R13 | Preview auth credential flow is explicit and tested | fn-1-postgres-and-better-auth-self-host.1, fn-1-postgres-and-better-auth-self-host.3, fn-1-postgres-and-better-auth-self-host.4, fn-1-postgres-and-better-auth-self-host.7 | — |
| R14 | Auth-only self-host smoke avoids sandbox credential dependency | fn-1-postgres-and-better-auth-self-host.6, fn-1-postgres-and-better-auth-self-host.7, fn-1-postgres-and-better-auth-self-host.8 | — |
| R15 | Better Auth schema namespace is fixed | fn-1-postgres-and-better-auth-self-host.2, fn-1-postgres-and-better-auth-self-host.8 | — |
| R16 | Auth-only smoke starts without sandbox provider credentials | fn-1-postgres-and-better-auth-self-host.2, fn-1-postgres-and-better-auth-self-host.6, fn-1-postgres-and-better-auth-self-host.7, fn-1-postgres-and-better-auth-self-host.8 | — |
| R17 | Auth-provider mode protects legacy Supabase deployments | fn-1-postgres-and-better-auth-self-host.1, fn-1-postgres-and-better-auth-self-host.2, fn-1-postgres-and-better-auth-self-host.3, fn-1-postgres-and-better-auth-self-host.4, fn-1-postgres-and-better-auth-self-host.8 | — |

## References
- `apps/api/src/config.ts:64` — current required database and Supabase env validation.
- `packages/db/src/client.ts:67` — existing Postgres/Drizzle client with explicit pool/timeouts.
- `packages/db/scripts/migrate.ts:110` — bootstrap currently waits for `auth.users` from GoTrue.
- `packages/db/drizzle/0000_bootstrap.sql:11` — bootstrap assumes Supabase auth/storage/roles.
- `packages/db/scripts/test-prereqs.sql:15` — test prerequisites create Supabase auth/storage/basejump stubs.
- `apps/api/src/middleware/auth.ts:41` — current API key, Supabase, and combined auth middleware split.
- `apps/api/src/shared/jwt-verify.ts:40` — current Supabase JWKS verifier.
- `apps/api/src/sandbox-proxy/preview-auth.ts:1` — preview auth path outside normal Hono middleware.
- `apps/web/src/lib/auth-token.ts:54` — web token cache/retry seam to preserve with provider-neutral naming.
- `apps/web/src/features/providers/auth-provider.tsx:30` — current Supabase session provider.
- `packages/sdk/src/platform/api-client.ts:85` — SDK/API bearer-token request seam.
- `apps/api/src/setup/index.ts:223` — owner bootstrap via Supabase admin API.
- `apps/api/src/accounts/core/bootstrap-personal-account.ts:16` — personal account bootstrap invariant.
- `apps/cli/src/commands/self-host.ts:887` — generated Supabase self-host topology.
- `apps/cli/scripts/self-host-e2e/run.sh:250` — current self-host auth check tied to Supabase endpoints.
- `tests/src/fixtures/supabase.ts:1` — current Supabase test user fixture.
- Better Auth docs: PostgreSQL/Drizzle adapters, Hono, Next, Bearer, JWT, Admin, API Key, Organization, 2FA, Passkey, SSO, and OpenAPI plugin docs.
