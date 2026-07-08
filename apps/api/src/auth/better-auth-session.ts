import { config } from '../config';
import { getBetterAuthRuntime } from './better-auth';
import { type HumanSessionPrincipal, createHumanSessionPrincipal } from './principal';

type BetterAuthSessionResponse = {
  user?: {
    id?: string;
    email?: string | null;
  } | null;
  session?: {
    id?: string;
    userId?: string;
    createdAt?: Date | string | number | null;
    expiresAt?: Date | string | number | null;
  } | null;
} | null;

export function isFreshBetterAuthSelfHost(): boolean {
  return (
    config.KORTIX_AUTH_PROVIDER === 'better_auth' &&
    config.KORTIX_AUTH_DEPLOYMENT_MODE === 'fresh_self_host'
  );
}

function epochSeconds(value: Date | string | number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    return value > 10_000_000_000 ? Math.floor(value / 1000) : Math.floor(value);
  }
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? Math.floor(time / 1000) : undefined;
}

export async function resolveBetterAuthHumanPrincipal(
  headers: Headers,
): Promise<HumanSessionPrincipal | null> {
  if (!isFreshBetterAuthSelfHost()) return null;

  const runtime = getBetterAuthRuntime() as {
    api?: {
      getSession?: (args: { headers: Headers }) => Promise<BetterAuthSessionResponse>;
    };
  };

  const getSession = runtime.api?.getSession;
  if (!getSession) {
    throw new Error('Better Auth runtime does not expose api.getSession');
  }

  const data = await getSession({ headers });
  if (!data?.user?.id) return null;

  return createHumanSessionPrincipal({
    provider: 'better_auth',
    userId: data.user.id,
    email: data.user.email ?? '',
    sessionId: data.session?.id,
    // Better Auth does not expose a Supabase-style Authenticator Assurance Level.
    // Leaving mfaAal unset intentionally safe-denies account-wide MFA gates.
    sessionIat: epochSeconds(data.session?.createdAt),
  });
}
