import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import type { DB as BetterAuthDrizzleDb } from '@better-auth/drizzle-adapter';
import { betterAuthAdapterSchema } from '@kortix/db';
import { betterAuth } from 'better-auth';
import { admin, bearer, jwt } from 'better-auth/plugins';
import { config } from '../config';
import { db } from '../shared/db';

export function parseBetterAuthList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

type BetterAuthRuntime = {
  handler: (request: Request) => Response | Promise<Response>;
  api: {
    createUser: (args: {
      body: {
        email: string;
        password: string;
        name: string;
        role?: string;
        data?: Record<string, unknown>;
      };
    }) => Promise<{ user?: { id?: string; email?: string | null } }>;
    getSession: (args: { headers: Headers }) => Promise<unknown>;
  };
};

let runtime: BetterAuthRuntime | null = null;

export function getBetterAuthRuntime() {
  if (config.KORTIX_AUTH_PROVIDER !== 'better_auth') {
    throw new Error('Better Auth runtime requested while KORTIX_AUTH_PROVIDER is not better_auth');
  }
  if (!runtime) {
    runtime = betterAuth({
      baseURL: config.BETTER_AUTH_URL,
      basePath: '/v1/auth',
      secret: config.BETTER_AUTH_SECRET,
      trustedOrigins: parseBetterAuthList(config.BETTER_AUTH_TRUSTED_ORIGINS),
      database: drizzleAdapter(db as unknown as BetterAuthDrizzleDb, {
        provider: 'pg',
        schema: betterAuthAdapterSchema,
        camelCase: true,
      }),
      emailAndPassword: {
        enabled: true,
      },
      plugins: [
        admin(),
        ...(config.BETTER_AUTH_BEARER_ENABLED ? [bearer()] : []),
        ...(config.BETTER_AUTH_JWT_ENABLED ? [jwt()] : []),
      ],
      advanced: {
        database: {
          generateId: 'uuid',
        },
        useSecureCookies: config.BETTER_AUTH_COOKIE_SECURE,
        defaultCookieAttributes: {
          sameSite: config.BETTER_AUTH_COOKIE_SAME_SITE,
          secure: config.BETTER_AUTH_COOKIE_SECURE,
        },
        ...(config.BETTER_AUTH_COOKIE_DOMAIN
          ? {
              crossSubDomainCookies: {
                enabled: true,
                domain: config.BETTER_AUTH_COOKIE_DOMAIN,
              },
            }
          : {}),
      },
    }) as BetterAuthRuntime;
  }
  return runtime;
}
