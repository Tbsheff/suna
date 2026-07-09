import 'server-only';

import { cookies } from 'next/headers';

import { isFreshSelfHostBetterAuth } from '@/lib/auth/runtime';
import { getServerPublicEnv } from '@/lib/public-env-server';
import { createClient } from '@/lib/supabase/server';

export type ServerAuthUser = {
  id: string;
  email?: string | null;
  user_metadata?: { locale?: string };
};

function internalBackendUrl(): string {
  return (
    process.env.KORTIX_INTERNAL_BACKEND_URL ||
    process.env.BACKEND_INTERNAL_URL ||
    process.env.BACKEND_URL ||
    process.env.KORTIX_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    'http://localhost:8008/v1'
  ).replace(/\/$/, '');
}

function cookieHeader(cookiesList: Awaited<ReturnType<typeof cookies>>): string {
  return cookiesList
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join('; ');
}

async function getBetterAuthServerUser(): Promise<ServerAuthUser | null> {
  const cookieStore = await cookies();
  const cookie = cookieHeader(cookieStore);
  if (!cookie) return null;

  const response = await fetch(`${internalBackendUrl()}/auth/get-session`, {
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      cookie,
    },
  });
  if (!response.ok) return null;

  const data = (await response.json().catch(() => null)) as {
    user?: { id?: string; email?: string | null } | null;
  } | null;
  return data?.user?.id
    ? {
        id: data.user.id,
        email: data.user.email ?? null,
        user_metadata: {},
      }
    : null;
}

export async function getServerAuthUser(): Promise<ServerAuthUser | null> {
  if (isFreshSelfHostBetterAuth(getServerPublicEnv())) {
    return getBetterAuthServerUser();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
