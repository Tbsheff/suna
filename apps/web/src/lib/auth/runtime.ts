import type { RuntimeEnv } from '@/lib/env-schema';

export type WebAuthProvider = 'supabase' | 'better_auth';
export type WebAuthDeploymentMode = 'dev' | 'managed' | 'legacy_self_host' | 'fresh_self_host';

export type AuthRuntimeEnv = Pick<
  RuntimeEnv,
  'AUTH_PROVIDER' | 'AUTH_DEPLOYMENT_MODE' | 'BACKEND_URL' | 'APP_URL'
>;

export function isFreshSelfHostBetterAuth(env: AuthRuntimeEnv): boolean {
  return env.AUTH_PROVIDER === 'better_auth' && env.AUTH_DEPLOYMENT_MODE === 'fresh_self_host';
}

export function authApiBaseUrl(env: Pick<RuntimeEnv, 'BACKEND_URL'>): string {
  return `${env.BACKEND_URL.replace(/\/+$/, '')}/auth`;
}

export function absoluteAuthApiBaseUrl(
  env: Pick<RuntimeEnv, 'BACKEND_URL' | 'APP_URL'>,
  requestOrigin?: string | null,
): string {
  const base = authApiBaseUrl(env);
  if (!base.startsWith('/')) return base;
  return new URL(base, requestOrigin || env.APP_URL).toString().replace(/\/+$/, '');
}

export async function betterAuthErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = await response.json();
    const message =
      typeof data?.message === 'string'
        ? data.message
        : typeof data?.error === 'string'
          ? data.error
          : typeof data?.detail === 'string'
            ? data.detail
            : null;
    return message || fallback;
  } catch {
    return fallback;
  }
}
