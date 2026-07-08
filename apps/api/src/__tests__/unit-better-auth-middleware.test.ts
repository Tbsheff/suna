import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';

const BETTER_AUTH_USER_ID = '018f3f2a-4a2b-7b12-9cde-123456789abc';
let betterAuthEnabled = true;
let betterAuthPrincipal: {
  kind: 'human_session';
  provider: 'better_auth';
  userId: string;
  userEmail: string;
  authType: 'better_auth';
  sessionId: string;
  sessionIat: number;
  sentryUser: { id: string; email: string };
  requestContextFields: ['userId', 'userEmail'];
} | null = null;
let supabaseVerifyCalls = 0;

mock.module('../auth/better-auth-session', () => ({
  isFreshBetterAuthSelfHost: () => betterAuthEnabled,
  resolveBetterAuthHumanPrincipal: async (headers: Headers) => {
    const hasCookie = headers.get('cookie')?.includes('better-auth.session_token=valid');
    const hasBearer = headers.get('authorization') === 'Bearer ba-token';
    if (!hasCookie && !hasBearer) return null;
    return betterAuthPrincipal;
  },
}));

mock.module('../shared/crypto', () => ({
  isAccountToken: (t: string) => t.startsWith('kortix_pat_'),
  isServiceAccountToken: (t: string) => t.startsWith('kortix_sa_'),
  isKortixToken: (t: string) => t.startsWith('kortix_'),
}));

mock.module('../repositories/service-accounts', () => ({
  validateServiceAccountToken: async (token: string) => {
    if (token === 'kortix_sa_live') {
      return { isValid: true, serviceAccountId: 'sa-1', accountId: 'acct-1' };
    }
    return { isValid: false, error: 'invalid service account' };
  },
}));

mock.module('../repositories/api-keys', () => ({
  validateSecretKey: async (token: string) => {
    if (token === 'kortix_api_live') {
      return { isValid: true, accountId: 'acct-1', type: 'api', keyId: 'key-1' };
    }
    if (token === 'kortix_sandbox_live') {
      return { isValid: true, accountId: 'acct-1', type: 'sandbox', keyId: 'key-sandbox', sandboxId: 'sandbox-1' };
    }
    return { isValid: false, error: 'invalid api key' };
  },
}));

mock.module('../repositories/account-tokens', () => ({
  validateAccountToken: async (token: string) => {
    if (token === 'kortix_pat_live') {
      return { isValid: true, userId: 'pat-user-1', accountId: 'acct-1', tokenId: 'pat-1' };
    }
    return { isValid: false, error: 'invalid PAT' };
  },
}));

mock.module('../shared/jwt-verify', () => ({
  verifySupabaseJwt: async () => {
    supabaseVerifyCalls += 1;
    return { ok: false, reason: 'invalid' };
  },
}));

mock.module('../shared/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () => ({ data: { user: null }, error: { message: 'invalid' } }),
    },
  }),
}));

mock.module('../shared/preview-ownership', () => ({
  canAccessPreviewSandbox: async ({ userId }: { userId?: string }) =>
    userId === BETTER_AUTH_USER_ID,
}));

mock.module('../shared/auth-audit', () => ({
  auditLoginSuccess: () => {},
  auditLoginFail: () => {},
}));

mock.module('../lib/sentry', () => ({ setSentryUser: () => {} }));
mock.module('../lib/request-context', () => ({ setContextField: () => {} }));
mock.module('../iam/sso-sync', () => ({ syncSsoMembership: async () => {} }));

mock.module('../config', () => ({
  config: {
    API_KEY_SECRET: 'test-api-key-secret-for-preview-credentials',
    KORTIX_AUTH_PROVIDER: 'better_auth',
    KORTIX_AUTH_DEPLOYMENT_MODE: 'fresh_self_host',
  },
}));

const { combinedAuth, supabaseAuth } = await import('../middleware/auth');
const { getAuthToken } = await import('../sandbox-proxy/routes/auth');
const { authenticatePreviewPrincipal } = await import('../sandbox-proxy/preview-auth');

function appWith(middleware: typeof combinedAuth) {
  const app = new Hono();
  app.use('/*', middleware);
  app.get('/probe', (c) =>
    c.json({
      userId: c.get('userId' as never),
      userEmail: c.get('userEmail' as never),
      authType: c.get('authType' as never),
      sessionId: c.get('sessionId' as never),
      sessionIat: c.get('sessionIat' as never),
      accountId: c.get('accountId' as never),
      iamTokenId: c.get('iamTokenId' as never),
      apiKeyType: c.get('apiKeyType' as never),
      sandboxId: c.get('sandboxId' as never),
    }),
  );
  app.get('/v1/projects/:projectId/git/clone-credential', (c) =>
    c.json({
      userId: c.get('userId' as never),
      accountId: c.get('accountId' as never),
      authType: c.get('authType' as never),
      apiKeyType: c.get('apiKeyType' as never),
      sandboxId: c.get('sandboxId' as never),
    }),
  );
  app.get('/v1/p/:sandboxId/:port/*', (c) =>
    c.json({
      userId: c.get('userId' as never),
      authType: c.get('authType' as never),
      sessionId: c.get('sessionId' as never),
    }),
  );
  app.get('/boom', () => {
    throw new Error('route exploded');
  });
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    return c.json({ error: err.message }, 500);
  });
  return app;
}

function previewAuthApp() {
  const app = new Hono();
  app.route('/v1/p/auth', getAuthToken);
  return app;
}

beforeEach(() => {
  betterAuthEnabled = true;
  betterAuthPrincipal = {
    kind: 'human_session',
    provider: 'better_auth',
    userId: BETTER_AUTH_USER_ID,
    userEmail: 'owner@example.com',
    authType: 'better_auth',
    sessionId: 'ba-session-1',
    sessionIat: 1_700_000_000,
    sentryUser: { id: BETTER_AUTH_USER_ID, email: 'owner@example.com' },
    requestContextFields: ['userId', 'userEmail'],
  };
  supabaseVerifyCalls = 0;
});

describe('Better Auth middleware handoff', () => {
  test('supabaseAuth accepts Better Auth browser cookies in fresh self-host', async () => {
    const res = await appWith(supabaseAuth).request('/probe', {
      headers: { Cookie: 'better-auth.session_token=valid' },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      userId: BETTER_AUTH_USER_ID,
      userEmail: 'owner@example.com',
      authType: 'better_auth',
      sessionId: 'ba-session-1',
      sessionIat: 1_700_000_000,
    });
  });

  test('combinedAuth accepts Better Auth browser cookies before missing-token rejection', async () => {
    const res = await appWith(combinedAuth).request('/probe', {
      headers: { Cookie: 'better-auth.session_token=valid' },
    });

    expect(res.status).toBe(200);
    expect((await res.json()).authType).toBe('better_auth');
  });

  test('combinedAuth accepts Better Auth bearer fallback without Supabase verification', async () => {
    const res = await appWith(combinedAuth).request('/probe', {
      headers: { Authorization: 'Bearer ba-token' },
    });

    expect(res.status).toBe(200);
    expect((await res.json()).authType).toBe('better_auth');
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('combinedAuth keeps PATs as PAT principals in fresh self-host mode', async () => {
    const res = await appWith(combinedAuth).request('/probe', {
      headers: { Authorization: 'Bearer kortix_pat_live' },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      userId: 'pat-user-1',
      accountId: 'acct-1',
      authType: 'pat',
      iamTokenId: 'pat-1',
    });
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('combinedAuth rejects invalid Kortix PATs without Supabase fallback in fresh self-host mode', async () => {
    const res = await appWith(combinedAuth).request('/probe', {
      headers: { Authorization: 'Bearer kortix_pat_bad' },
    });

    expect(res.status).toBe(401);
    expect(await res.text()).toContain('invalid PAT');
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('combinedAuth keeps service-account bearers separate from human sessions', async () => {
    const res = await appWith(combinedAuth).request('/probe', {
      headers: { Authorization: 'Bearer kortix_sa_live' },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      userId: 'sa-1',
      accountId: 'acct-1',
      authType: 'service_account',
      iamTokenId: 'sa-1',
    });
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('combinedAuth keeps Kortix API keys in the apiKey taxonomy', async () => {
    const res = await appWith(combinedAuth).request('/probe', {
      headers: { Authorization: 'Bearer kortix_api_live' },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      userId: 'acct-1',
      accountId: 'acct-1',
      authType: 'apiKey',
      apiKeyType: 'api',
    });
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('supabaseAuth accepts sandbox tokens only on sandbox-token fallback routes', async () => {
    const res = await appWith(supabaseAuth).request('/v1/projects/project-1/git/clone-credential', {
      headers: { Authorization: 'Bearer kortix_sandbox_live' },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      userId: 'acct-1',
      accountId: 'acct-1',
      authType: 'apiKey',
      apiKeyType: 'sandbox',
      sandboxId: 'sandbox-1',
    });
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('fresh self-host rejects legacy Supabase JWTs predictably', async () => {
    const res = await appWith(supabaseAuth).request('/probe', {
      headers: { Authorization: 'Bearer legacy-supabase-jwt' },
    });

    expect(res.status).toBe(401);
    expect(await res.text()).toContain('Invalid or expired Better Auth session');
    expect(supabaseVerifyCalls).toBe(0);
  });

  test('preview routes mint an opaque preview credential from Better Auth cookies', async () => {
    const res = await appWith(combinedAuth).request('/v1/p/sandbox-1/8000/status', {
      headers: { Cookie: 'better-auth.session_token=valid' },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('__preview_session=kortix_preview_');
  });

  test('/v1/p/auth accepts Better Auth cookies and returns a WebSocket-compatible opaque credential', async () => {
    const res = await previewAuthApp().request('/v1/p/auth', {
      method: 'POST',
      headers: { Cookie: 'better-auth.session_token=valid' },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.preview_token).toStartWith('kortix_preview_');
    expect(res.headers.get('set-cookie')).toContain('__preview_session=kortix_preview_');
    await expect(authenticatePreviewPrincipal(body.preview_token, 'sandbox-1')).resolves.toBe(BETTER_AUTH_USER_ID);
  });

  test('preview routes accept an already-minted opaque preview session cookie without Better Auth cookies', async () => {
    const mint = await previewAuthApp().request('/v1/p/auth', {
      method: 'POST',
      headers: { Cookie: 'better-auth.session_token=valid' },
    });
    const body = await mint.json();

    const res = await appWith(combinedAuth).request('/v1/p/sandbox-1/8000/status', {
      headers: { Cookie: `__preview_session=${encodeURIComponent(body.preview_token)}` },
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      userId: BETTER_AUTH_USER_ID,
      authType: 'preview',
    });
    expect(res.headers.get('set-cookie')).toContain('__preview_session=kortix_preview_');
  });

  test('expired opaque preview cookies refresh from a valid Better Auth browser session', async () => {
    const res = await appWith(combinedAuth).request('/v1/p/sandbox-1/8000/status', {
      headers: {
        Cookie: 'better-auth.session_token=valid; __preview_session=kortix_preview_expired.invalid',
      },
    });

    expect(res.status).toBe(200);
    expect((await res.json()).authType).toBe('better_auth');
    expect(res.headers.get('set-cookie')).toContain('__preview_session=kortix_preview_');
  });

  test('downstream route errors stay route errors after Better Auth verification', async () => {
    const res = await appWith(combinedAuth).request('/boom', {
      headers: { Cookie: 'better-auth.session_token=valid' },
    });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'route exploded' });
  });
});
