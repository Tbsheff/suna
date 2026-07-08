import { expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

import { optionalEnvValue, requireEnvValue } from './env';
import { json } from './http';

type AuthProvider = 'better_auth' | 'supabase';
const require = createRequire(import.meta.url);

export interface AuthUser {
  id: string;
  email?: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
  token_type: string;
  user: AuthUser;
  cookie?: string;
  provider: AuthProvider;
}

interface AuthOptions {
  apiUrl?: string;
  supabaseUrl?: string;
  password: string;
  envFiles?: string[];
  provider?: AuthProvider;
}

function envFiles(options: AuthOptions): string[] {
  return options.envFiles ?? ['apps/web/.env', 'apps/api/.env'];
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function pickEnv(names: string[], files: string[]): string | undefined {
  for (const name of names) {
    const value = optionalEnvValue(name, ...files);
    if (value) return value;
  }
  return undefined;
}

function apiUrl(options: AuthOptions): string {
  const files = envFiles(options);
  const raw =
    options.apiUrl ||
    pickEnv(['E2E_API_URL', 'KORTIX_PUBLIC_BACKEND_URL', 'NEXT_PUBLIC_BACKEND_URL'], files) ||
    'http://localhost:13738/v1';
  const normalized = stripTrailingSlash(raw);
  return normalized.endsWith('/v1') ? normalized : `${normalized}/v1`;
}

function supabaseUrl(options: AuthOptions): string {
  return stripTrailingSlash(options.supabaseUrl || optionalEnvValue('E2E_SUPABASE_URL', ...envFiles(options)) || 'http://localhost:13740');
}

function authProvider(options: AuthOptions): AuthProvider {
  if (options.provider) return options.provider;
  const files = envFiles(options);
  const explicit = pickEnv(['E2E_AUTH_PROVIDER', 'KORTIX_AUTH_PROVIDER', 'KORTIX_PUBLIC_AUTH_PROVIDER', 'NEXT_PUBLIC_AUTH_PROVIDER'], files);
  if (explicit === 'supabase' || explicit === 'better_auth') return explicit;
  return 'better_auth';
}

function cookieHeader(setCookie: string | null): string {
  if (!setCookie) return '';
  return setCookie
    .split(/,(?=\s*[^;,]+=)/)
    .map((part) => part.trim().split(';', 1)[0])
    .filter(Boolean)
    .join('; ');
}

async function withPg<T>(connectionString: string, fn: (client: any) => Promise<T>): Promise<T> {
  const local = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  const { Client } = require('pg') as any;
  const client = new Client({ connectionString, ssl: local ? false : true });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

function isTestEmail(email: string): boolean {
  return /@(example|kortix|ke2e\.kortix)\.test$/i.test(email);
}

async function deleteBetterAuthTestUser(userId: string, options: Omit<AuthOptions, 'password'>): Promise<void> {
  const files = options.envFiles ?? ['apps/web/.env', 'apps/api/.env'];
  const databaseUrl = pickEnv(['E2E_DATABASE_URL', 'DATABASE_URL'], files);
  if (!databaseUrl) {
    throw new Error('Better Auth test user cleanup requires E2E_DATABASE_URL or DATABASE_URL');
  }

  await withPg(databaseUrl, async (client) => {
    const { rows } = await client.query(
      'SELECT email FROM better_auth."user" WHERE id = $1',
      [userId],
    );
    const email = rows[0]?.email as string | undefined;
    if (!email) return;
    if (!isTestEmail(email)) {
      throw new Error(`Refusing to delete non-test Better Auth user ${userId} (${email})`);
    }

    await client.query('BEGIN');
    try {
      await client.query('DELETE FROM kortix.account_tokens WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM kortix.account_members WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM kortix.accounts WHERE account_id = $1', [userId]);
      await client.query('DELETE FROM better_auth."user" WHERE id = $1', [userId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}

function trustedAuthHeader(value: string, name: string): string {
  if (!/^[A-Za-z0-9._~+/=-]+$/.test(value)) {
    throw new Error(`${name} contains characters that are not valid in an auth header`);
  }
  return value;
}

export async function createAuthUser(email: string, options: AuthOptions): Promise<AuthUser> {
  if (authProvider(options) === 'better_auth') {
    const response = await fetch(`${apiUrl(options)}/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        email,
        password: options.password,
        name: email.split('@')[0] || email,
      }),
    });
    const body = await json<{ user?: AuthUser } & AuthUser>(response, [200, 201]);
    const user = body.user ?? body;
    if (!user.id) throw new Error(`Better Auth sign-up did not return a user id for ${email}`);
    return { id: user.id, email: user.email ?? email };
  }

  const serviceRoleKey = trustedAuthHeader(
    requireEnvValue('SUPABASE_SERVICE_ROLE_KEY', ...envFiles(options)),
    'SUPABASE_SERVICE_ROLE_KEY',
  );
  const response = await fetch(`${supabaseUrl(options)}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password: options.password,
      email_confirm: true,
    }),
  });
  const body = await json<{ user?: AuthUser } & AuthUser>(response, 200);
  return body.user ?? body;
}

export async function deleteAuthUser(userId: string, options: Omit<AuthOptions, 'password'>): Promise<void> {
  if (authProvider(options as AuthOptions) === 'better_auth') {
    await deleteBetterAuthTestUser(userId, options);
    return;
  }

  const serviceRoleKey = optionalEnvValue(
    'SUPABASE_SERVICE_ROLE_KEY',
    ...(options.envFiles ?? ['apps/web/.env', 'apps/api/.env']),
  );
  if (!serviceRoleKey) return;
  const trustedServiceRoleKey = trustedAuthHeader(serviceRoleKey, 'SUPABASE_SERVICE_ROLE_KEY');
  await fetch(`${supabaseUrl(options as AuthOptions)}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: {
      apikey: trustedServiceRoleKey,
      Authorization: `Bearer ${trustedServiceRoleKey}`,
    },
  }).catch(() => {});
}

function accessTokenFromBetterAuthBody(body: Record<string, unknown>): string | null {
  const candidates = [
    body.token,
    body.access_token,
    body.accessToken,
    (body.session as Record<string, unknown> | undefined)?.token,
    (body.session as Record<string, unknown> | undefined)?.access_token,
    (body.session as Record<string, unknown> | undefined)?.accessToken,
  ];
  return candidates.find((value): value is string => typeof value === 'string' && value.length > 0) ?? null;
}

async function mintApiBearerFromCookie(base: string, cookie: string, email: string): Promise<string> {
  const response = await fetch(`${base}/accounts/tokens`, {
    method: 'POST',
    headers: {
      Cookie: cookie,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: `e2e-${email}-${Date.now()}`.slice(0, 80) }),
  });
  const body = await json<{ secret_key?: string; token?: string }>(response, [200, 201]);
  const token = body.secret_key ?? body.token;
  if (!token) throw new Error(`Better Auth cookie sign-in did not return or mint an API bearer for ${email}`);
  return token;
}

export async function signIn(email: string, options: AuthOptions): Promise<AuthSession> {
  if (authProvider(options) === 'better_auth') {
    const base = apiUrl(options);
    const response = await fetch(`${base}/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, password: options.password }),
    });
    const body = await json<{ user?: AuthUser } & Record<string, unknown>>(response, 200);
    const cookie = cookieHeader(response.headers.get('set-cookie'));
    const accessToken = accessTokenFromBetterAuthBody(body) ?? (cookie ? await mintApiBearerFromCookie(base, cookie, email) : null);
    if (!accessToken) throw new Error(`Better Auth sign-in did not produce a bearer or cookie for ${email}`);
    const user = body.user ?? (body as AuthUser);
    return {
      access_token: accessToken,
      refresh_token: '',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      expires_in: 3600,
      token_type: 'Bearer',
      user: { id: user.id, email: user.email ?? email },
      cookie,
      provider: 'better_auth',
    };
  }

  const files = envFiles(options);
  const anonKey = trustedAuthHeader(
    optionalEnvValue('SUPABASE_ANON_KEY', ...files) ||
      requireEnvValue('NEXT_PUBLIC_SUPABASE_ANON_KEY', ...files),
    'SUPABASE_ANON_KEY',
  );
  return json<AuthSession>(
    await fetch(`${supabaseUrl(options)}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: options.password }),
    }),
    200,
  ).then((session) => ({ ...session, provider: 'supabase' as const }));
}

export async function installBrowserSession(
  page: Page,
  session: AuthSession,
  returnUrl: string,
  password: string,
): Promise<void> {
  await page.context().clearCookies();
  await page.goto('/favicon.png', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto('/auth', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2_000);

  const lockScreen = page.getByText('Click or press Enter to sign in');
  if (await lockScreen.isVisible({ timeout: 5_000 }).catch(() => false)) {
    const emailInput = page.locator('input[name="email"]');
    for (let attempt = 0; attempt < 3 && !(await emailInput.isVisible().catch(() => false)); attempt++) {
      await page.locator('div.fixed.inset-0.cursor-pointer').first().click({ force: true });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(750);
    }
  }

  await expect(page.locator('input[name="email"]')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('tab', { name: /^Sign in$/i }).click();
  const usePassword = page.getByRole('button', { name: /Use password instead/i });
  if (await usePassword.isVisible().catch(() => false)) {
    await usePassword.click();
  }
  await page.locator('input[name="email"]').fill(session.user.email || '');
  await page.locator('input[name="password"]').fill(password);
  await page.locator('form').getByRole('button', { name: /^Sign in$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/auth'), { timeout: 30_000 });
  await page.goto(returnUrl, { waitUntil: 'domcontentloaded' });
}
