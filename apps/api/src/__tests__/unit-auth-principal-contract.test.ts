import { describe, expect, mock, test } from 'bun:test';

mock.module('@sentry/bun', () => ({
  init: () => {},
  setUser: () => {},
  setTag: () => {},
}));

const {
  AUTH_CONTEXT_FIELD_MATRIX,
  AUTH_PRINCIPAL_KINDS,
  AUTH_PROVIDER_MODE_CONTRACT,
  BETTER_AUTH_IDENTITY_CONTRACT,
  BROWSER_API_AUTH_CONTRACT,
  PREVIEW_AUTH_CREDENTIAL_CONTRACT,
  createHumanSessionPrincipal,
  isUuidCompatibleUserId,
} = await import('../auth/principal');

const REQUIRED_CONTEXT_FIELDS = [
  'userId',
  'userEmail',
  'accountId',
  'authType',
  'sessionId',
  'sessionIat',
  'mfaAal',
  'iamTokenId',
  'agentGrant',
  'sentryUser',
  'requestContextFields',
] as const;

describe('auth principal contract', () => {
  test('keeps every principal kind distinct', () => {
    expect(AUTH_PRINCIPAL_KINDS).toEqual([
      'human_session',
      'pat',
      'service_account',
      'sandbox_session',
      'kortix_api_key',
      'preview_session',
      'internal_service',
    ]);
  });

  test('maps every principal kind across required downstream context fields', () => {
    for (const kind of AUTH_PRINCIPAL_KINDS) {
      expect(Object.keys(AUTH_CONTEXT_FIELD_MATRIX[kind]).sort()).toEqual(
        [...REQUIRED_CONTEXT_FIELDS].sort(),
      );
    }
    expect(AUTH_CONTEXT_FIELD_MATRIX.human_session.mfaAal).toBe('optional');
    expect(AUTH_CONTEXT_FIELD_MATRIX.service_account.iamTokenId).toBe('required');
    expect(AUTH_CONTEXT_FIELD_MATRIX.pat.agentGrant).toBe('optional');
  });

  test('requires Better Auth user ids to stay UUID-compatible', () => {
    expect(BETTER_AUTH_IDENTITY_CONTRACT.userIdFormat).toBe('uuid');
    expect(isUuidCompatibleUserId('018f3f2a-4a2b-7b12-9cde-123456789abc')).toBe(true);
    expect(isUuidCompatibleUserId('usr_018f3f2a4a2b')).toBe(false);
  });

  test('keeps legacy Supabase behavior behind provider mode', () => {
    expect(AUTH_PROVIDER_MODE_CONTRACT.defaultProvider).toBe('supabase');
    expect(AUTH_PROVIDER_MODE_CONTRACT.freshSelfHostProvider).toBe('better_auth');
    expect(createHumanSessionPrincipal({
      provider: 'supabase',
      userId: '018f3f2a-4a2b-7b12-9cde-123456789abc',
      email: 'owner@example.com',
    }).authType).toBe('supabase');
    expect(createHumanSessionPrincipal({
      provider: 'better_auth',
      userId: '018f3f2a-4a2b-7b12-9cde-123456789abc',
      email: 'owner@example.com',
    }).authType).toBe('better_auth');
    expect(() => createHumanSessionPrincipal({
      provider: 'better_auth',
      userId: 'usr_018f3f2a4a2b',
      email: 'owner@example.com',
    })).toThrow('Better Auth user IDs must be UUID-compatible');
  });

  test('documents browser and preview auth contracts separately', () => {
    expect(BROWSER_API_AUTH_CONTRACT.legacySupabase.authenticatedFetchWithoutBearer)
      .toBe('return_auth_error_before_request');
    expect(BROWSER_API_AUTH_CONTRACT.betterAuth.credentials).toBe('include');
    expect(BROWSER_API_AUTH_CONTRACT.betterAuth.cors.trustedOriginsEnv)
      .toBe('BETTER_AUTH_TRUSTED_ORIGINS');

    expect(PREVIEW_AUTH_CREDENTIAL_CONTRACT.mintEndpoint).toBe('POST /v1/p/auth');
    expect(PREVIEW_AUTH_CREDENTIAL_CONTRACT.cookieName).toBe('__preview_session');
    expect(PREVIEW_AUTH_CREDENTIAL_CONTRACT.websocketUpgrade).toContain('token query param');
    expect(PREVIEW_AUTH_CREDENTIAL_CONTRACT.doesNotDependOn).toContain('Supabase');
  });
});
