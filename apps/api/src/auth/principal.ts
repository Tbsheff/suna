import type { Context } from 'hono';
import type { AgentGrant } from '@kortix/db';
import { setSentryUser } from '../lib/sentry';
import { setContextField } from '../lib/request-context';

export const AUTH_PROVIDERS = ['supabase', 'better_auth'] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

export const AUTH_DEPLOYMENT_MODES = [
  'dev',
  'managed',
  'legacy_self_host',
  'fresh_self_host',
] as const;
export type AuthDeploymentMode = (typeof AUTH_DEPLOYMENT_MODES)[number];

export const BETTER_AUTH_BROWSER_API_AUTH_MODES = [
  'cookie',
  'short_lived_bearer',
  'cookie_and_short_lived_bearer',
] as const;
export type BetterAuthBrowserApiAuthMode = (typeof BETTER_AUTH_BROWSER_API_AUTH_MODES)[number];

export const AUTH_PRINCIPAL_KINDS = [
  'human_session',
  'pat',
  'service_account',
  'sandbox_session',
  'kortix_api_key',
  'preview_session',
  'internal_service',
] as const;
export type AuthPrincipalKind = (typeof AUTH_PRINCIPAL_KINDS)[number];

export type DownstreamAuthType =
  | 'supabase'
  | 'better_auth'
  | 'pat'
  | 'apiKey'
  | 'service_account'
  | 'preview'
  | 'internal_service';

export const UUID_COMPATIBLE_USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidCompatibleUserId(value: string): boolean {
  return UUID_COMPATIBLE_USER_ID_PATTERN.test(value);
}

type RequestContextField = 'userId' | 'userEmail' | 'accountId' | 'sandboxId' | 'sessionId';

interface PrincipalBase {
  kind: AuthPrincipalKind;
  userId?: string;
  userEmail?: string;
  accountId?: string;
  authType: DownstreamAuthType;
  apiKeyType?: 'user' | 'sandbox';
  keyId?: string;
  sandboxId?: string;
  tokenProjectId?: string;
  sessionId?: string;
  sessionIat?: number;
  mfaAal?: string;
  iamTokenId?: string;
  agentGrant?: AgentGrant | null;
  sentryUser?: { id: string; email?: string; accountId?: string };
  requestContextFields?: RequestContextField[];
}

export interface HumanSessionPrincipal extends PrincipalBase {
  kind: 'human_session';
  provider: AuthProvider;
  userId: string;
  userEmail: string;
  authType: 'supabase' | 'better_auth';
}

export interface PatPrincipal extends PrincipalBase {
  kind: 'pat';
  userId: string;
  authType: 'pat';
}

export interface ServiceAccountPrincipal extends PrincipalBase {
  kind: 'service_account';
  userId: string;
  accountId: string;
  authType: 'service_account';
  iamTokenId: string;
}

export interface SandboxSessionPrincipal extends PrincipalBase {
  kind: 'sandbox_session';
  authType: 'apiKey';
  apiKeyType: 'sandbox';
  sandboxId: string;
}

export interface KortixApiKeyPrincipal extends PrincipalBase {
  kind: 'kortix_api_key';
  authType: 'apiKey';
  apiKeyType: 'user' | 'sandbox';
}

export interface PreviewSessionPrincipal extends PrincipalBase {
  kind: 'preview_session';
  authType: 'preview';
  userId: string;
  sessionId: string;
}

export interface InternalServicePrincipal extends PrincipalBase {
  kind: 'internal_service';
  authType: 'internal_service';
  userId: string;
}

export type AuthPrincipal =
  | HumanSessionPrincipal
  | PatPrincipal
  | ServiceAccountPrincipal
  | SandboxSessionPrincipal
  | KortixApiKeyPrincipal
  | PreviewSessionPrincipal
  | InternalServicePrincipal;

export function createHumanSessionPrincipal(args: {
  provider: AuthProvider;
  userId: string;
  email: string;
  sessionId?: string;
  sessionIat?: number;
  mfaAal?: string;
}): HumanSessionPrincipal {
  if (args.provider === 'better_auth' && !isUuidCompatibleUserId(args.userId)) {
    throw new Error('Better Auth user IDs must be UUID-compatible');
  }

  return {
    kind: 'human_session',
    provider: args.provider,
    userId: args.userId,
    userEmail: args.email,
    authType: args.provider === 'better_auth' ? 'better_auth' : 'supabase',
    sessionId: args.sessionId,
    sessionIat: args.sessionIat,
    mfaAal: args.mfaAal,
    sentryUser: { id: args.userId, email: args.email || undefined },
    requestContextFields: ['userId', 'userEmail'],
  };
}

export function applyAuthPrincipal(c: Context, principal: AuthPrincipal): void {
  if (principal.userId !== undefined) c.set('userId', principal.userId);
  if (principal.userEmail !== undefined) c.set('userEmail', principal.userEmail);
  if (principal.accountId !== undefined) c.set('accountId', principal.accountId);
  c.set('authType', principal.authType);
  if (principal.apiKeyType !== undefined) c.set('apiKeyType', principal.apiKeyType);
  if (principal.keyId !== undefined) c.set('keyId', principal.keyId);
  if (principal.sandboxId !== undefined) c.set('sandboxId', principal.sandboxId);
  if (principal.tokenProjectId !== undefined) c.set('tokenProjectId', principal.tokenProjectId);
  if (principal.sessionId !== undefined) c.set('sessionId', principal.sessionId);
  if (principal.sessionIat !== undefined) c.set('sessionIat', principal.sessionIat);
  if (principal.mfaAal !== undefined) c.set('mfaAal', principal.mfaAal);
  if (principal.iamTokenId !== undefined) c.set('iamTokenId', principal.iamTokenId);
  if ('agentGrant' in principal) c.set('agentGrant', principal.agentGrant ?? null);

  if (principal.sentryUser) {
    setSentryUser(principal.sentryUser);
  }

  for (const field of principal.requestContextFields ?? []) {
    const value = principal[field];
    if (typeof value === 'string' && value.length > 0) {
      setContextField(field, value);
    }
  }
}

type ContextFieldState = 'required' | 'optional' | 'derived' | 'not_set';

export const AUTH_CONTEXT_FIELD_MATRIX: Record<
  AuthPrincipalKind,
  Record<
    | 'userId'
    | 'userEmail'
    | 'accountId'
    | 'authType'
    | 'sessionId'
    | 'sessionIat'
    | 'mfaAal'
    | 'iamTokenId'
    | 'agentGrant'
    | 'sentryUser'
    | 'requestContextFields',
    ContextFieldState
  >
> = {
  human_session: {
    userId: 'required',
    userEmail: 'required',
    accountId: 'derived',
    authType: 'required',
    sessionId: 'optional',
    sessionIat: 'optional',
    mfaAal: 'optional',
    iamTokenId: 'not_set',
    agentGrant: 'not_set',
    sentryUser: 'required',
    requestContextFields: 'required',
  },
  pat: {
    userId: 'required',
    userEmail: 'not_set',
    accountId: 'optional',
    authType: 'required',
    sessionId: 'optional',
    sessionIat: 'not_set',
    mfaAal: 'not_set',
    iamTokenId: 'optional',
    agentGrant: 'optional',
    sentryUser: 'required',
    requestContextFields: 'required',
  },
  service_account: {
    userId: 'required',
    userEmail: 'not_set',
    accountId: 'required',
    authType: 'required',
    sessionId: 'not_set',
    sessionIat: 'not_set',
    mfaAal: 'not_set',
    iamTokenId: 'required',
    agentGrant: 'not_set',
    sentryUser: 'required',
    requestContextFields: 'required',
  },
  sandbox_session: {
    userId: 'derived',
    userEmail: 'not_set',
    accountId: 'required',
    authType: 'required',
    sessionId: 'not_set',
    sessionIat: 'not_set',
    mfaAal: 'not_set',
    iamTokenId: 'not_set',
    agentGrant: 'not_set',
    sentryUser: 'required',
    requestContextFields: 'required',
  },
  kortix_api_key: {
    userId: 'derived',
    userEmail: 'not_set',
    accountId: 'required',
    authType: 'required',
    sessionId: 'not_set',
    sessionIat: 'not_set',
    mfaAal: 'not_set',
    iamTokenId: 'not_set',
    agentGrant: 'not_set',
    sentryUser: 'required',
    requestContextFields: 'required',
  },
  preview_session: {
    userId: 'required',
    userEmail: 'not_set',
    accountId: 'derived',
    authType: 'required',
    sessionId: 'required',
    sessionIat: 'optional',
    mfaAal: 'not_set',
    iamTokenId: 'not_set',
    agentGrant: 'not_set',
    sentryUser: 'optional',
    requestContextFields: 'required',
  },
  internal_service: {
    userId: 'required',
    userEmail: 'not_set',
    accountId: 'optional',
    authType: 'required',
    sessionId: 'not_set',
    sessionIat: 'not_set',
    mfaAal: 'not_set',
    iamTokenId: 'not_set',
    agentGrant: 'not_set',
    sentryUser: 'optional',
    requestContextFields: 'required',
  },
};

export const AUTH_PROVIDER_MODE_CONTRACT = {
  legacySupabaseModes: ['dev', 'managed', 'legacy_self_host'] satisfies AuthDeploymentMode[],
  betterAuthMode: 'fresh_self_host' satisfies AuthDeploymentMode,
  defaultProvider: 'supabase' satisfies AuthProvider,
  freshSelfHostProvider: 'better_auth' satisfies AuthProvider,
  supabaseEnvRemainsAvailable: true,
};

export const BETTER_AUTH_IDENTITY_CONTRACT = {
  userIdFormat: 'uuid',
  reason: 'Kortix account bootstrap and existing auth_user_id columns are UUID-based.',
  migrationRequiredIfNonUuid: true,
} as const;

export const BROWSER_API_AUTH_CONTRACT = {
  legacySupabase: {
    mode: 'bearer',
    authenticatedFetchWithoutBearer: 'return_auth_error_before_request',
    credentials: 'omit',
  },
  betterAuth: {
    defaultMode: 'cookie' satisfies BetterAuthBrowserApiAuthMode,
    credentials: 'include',
    cors: {
      allowCredentials: true,
      trustedOriginsEnv: 'BETTER_AUTH_TRUSTED_ORIGINS',
      exposedHeadersEnv: 'BETTER_AUTH_EXPOSED_HEADERS',
    },
    bearerFallback: 'short_lived_only_when_BETTER_AUTH_BEARER_ENABLED=true',
  },
} as const;

export const PREVIEW_AUTH_CREDENTIAL_CONTRACT = {
  mintEndpoint: 'POST /v1/p/auth',
  credentialKind: 'opaque_preview_session',
  cookieName: '__preview_session',
  cookiePath: '/v1/p/',
  refresh: 'repeat POST /v1/p/auth with the current app session or short-lived bearer',
  iframe: 'uses the HttpOnly preview cookie minted by /v1/p/auth',
  subdomainPreview: 'extracts Authorization, X-Kortix-Token, token query param, then preview cookie',
  websocketUpgrade: 'uses token query param or a refreshed preview credential',
  doesNotDependOn: 'raw Supabase bearer tokens after Better Auth cutover',
} as const;
