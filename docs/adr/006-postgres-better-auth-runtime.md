# ADR-006: Postgres and Better Auth Fresh Self-Host Runtime

- **Status:** Accepted
- **Date:** 2026-07-08
- **Deciders:** Platform Engineering

## Context

Fresh self-host should run without Supabase Auth, GoTrue, PostgREST, or Kong.
Kortix already owns the product authorization model: accounts, account members,
project roles, PATs, service accounts, sandbox tokens, billing, and audit state.
The migration needs a provider-owned human identity/session layer without
turning Better Auth organizations or API keys into the Kortix IAM source of
truth.

Existing Supabase-backed managed/dev/legacy deployments also need a safe runway.
They should keep their verifier until a deliberate cutover instead of being
silently switched by missing env vars or shared code paths.

## Decision

Fresh self-host uses normal Postgres plus Better Auth behind explicit mode env:

```env
KORTIX_AUTH_PROVIDER=better_auth
KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host
```

The Better Auth schema is repo-owned under `better_auth.*` through
`betterAuthAdapterSchema` and normal migrations. Fresh Postgres bootstrap keeps
small compatibility shims for legacy baseline references (`auth.users`,
`auth.uid()`, `auth.role()`, `basejump.account_user`, and Supabase roles), but
those shims are not an identity provider.

Browser auth is cookie-first. The web reads public mode env
`KORTIX_PUBLIC_AUTH_PROVIDER` / `KORTIX_PUBLIC_AUTH_DEPLOYMENT_MODE` (or
`NEXT_PUBLIC_*`) and fresh Better Auth maps to SDK `browserAuthMode: "cookie"`.
Preview access uses signed opaque `kortix_preview_...` credentials minted from
`/v1/p/auth` with `API_KEY_SECRET`; raw Supabase bearer tokens are not reused for
preview.

The self-host CLI generates auth-only fresh installs by default with
`ALLOWED_SANDBOX_PROVIDERS=none`. Setup, owner bootstrap, Better Auth sign-in,
accounts, and projects can run before Daytona credentials exist. Sandbox-backed
endpoints return `SANDBOX_PROVIDERS_UNAVAILABLE` / 503 until the operator runs
`kortix self-host configure`.

Legacy Supabase self-host instances are not rewritten in place. Operators must
back up, create a fresh Better Auth instance, or run an explicit migration flow.
Cutover invalidates existing browser sessions. OAuth/social login, magic links,
MFA/AAL, SSO provider import, mobile handoff, and Supabase Storage replacement
are deferred follow-up slices.

## Consequences

**Positive**

- Fresh self-host can boot on standard Postgres without local Supabase services.
- Better Auth session state has a clean namespace and migration path.
- Browser sessions stay cookie-first while CLI/API clients keep PAT/bearer
  compatibility.
- Auth-only smoke tests can prove setup without sandbox provider credentials.
- Legacy deployments keep a predictable Supabase path until cutover.

**Negative**

- Cutover is not session-preserving; operators must plan backup and re-login.
- Deferred OAuth, MFA, SSO, mobile, and storage migrations need explicit product
  messaging and follow-up implementation.
- The compatibility shims must be documented carefully so future code does not
  mistake them for GoTrue.

## Alternatives Considered

- **Keep Supabase local for self-host.** Rejected because the self-host target is
  a simpler Postgres + app stack without GoTrue/PostgREST/Kong dependencies.
- **Replace Kortix IAM with Better Auth Organization/API Key plugins.** Rejected
  for v1 because Kortix authorization, PATs, service accounts, sandbox identity,
  billing, and project roles already exist and need continuity.
- **Implicitly choose Better Auth when Supabase env is missing.** Rejected
  because managed/dev/legacy deployments need an explicit mode gate and clear
  failure messages.
