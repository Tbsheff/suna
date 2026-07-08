/**
 * Preview Auth Endpoint — POST /v1/p/auth
 *
 * Validates the user's JWT (from Authorization header) and sets a session
 * cookie (__preview_session) as a host-only cookie (no Domain= attribute).
 * This scopes the cookie to the exact origin that served the response,
 * enabling subdomain-based routing without ?token= on every request.
 *
 * Called by the frontend once on mount before loading a preview iframe.
 */

import { createRoute, z } from '@hono/zod-openapi';
import {
  isFreshBetterAuthSelfHost,
  resolveBetterAuthHumanPrincipal,
} from '../../auth/better-auth-session';
import {
  PREVIEW_CREDENTIAL_MAX_AGE_SECONDS,
  PREVIEW_SESSION_COOKIE,
  mintPreviewCredential,
} from '../../auth/preview-credential';
import { ErrorSchema, auth, json, makeOpenApiApp } from '../../openapi';
import { validateSecretKey } from '../../repositories/api-keys';
import { isKortixToken } from '../../shared/crypto';
import { getSupabase } from '../../shared/supabase';

const getAuthToken = makeOpenApiApp();

getAuthToken.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['preview'],
    summary: 'Exchange a bearer token for a preview session cookie',
    description:
      'Validates the Authorization bearer token (Supabase JWT or Kortix token) and ' +
      'sets the host-only __preview_session cookie scoped to Path=/v1/p/, enabling ' +
      'subdomain-based preview routing without ?token= on every request.',
    ...auth,
    responses: {
      200: json(
        z.object({
          ok: z.boolean(),
          preview_token: z.string().optional(),
        }),
        'Cookie set',
      ),
      401: json(ErrorSchema, 'Unauthorized'),
    },
  }),
  // NOTE: token comes from the Authorization header (manual read), not a typed
  // request body — keep the original header parsing + error contract verbatim.
  async (c) => {
    const authHeader = c.req.header('Authorization');
    let token: string | undefined;

    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    }

    let previewCredential: string | null = null;

    // Validate token. Fresh self-host web users use Better Auth cookies by
    // default, so Authorization is optional there; bearer remains a fallback
    // when Better Auth's bearer plugin is enabled.
    if (token && isKortixToken(token)) {
      const result = await validateSecretKey(token);
      if (!result.isValid) {
        return c.json({ error: result.error || 'Invalid Kortix token' }, 401);
      }
      previewCredential = token;
    } else if (isFreshBetterAuthSelfHost()) {
      const principal = await resolveBetterAuthHumanPrincipal(c.req.raw.headers);
      if (!principal) {
        return c.json({ error: 'Invalid or expired Better Auth session' }, 401);
      }
      previewCredential = mintPreviewCredential({
        userId: principal.userId,
        sessionId: principal.sessionId,
      });
    } else {
      if (!token) {
        return c.json({ error: 'Missing Authorization header' }, 401);
      }
      try {
        const supabase = getSupabase();
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser(token);
        if (error || !user) {
          return c.json({ error: 'Invalid or expired token' }, 401);
        }
      } catch {
        return c.json({ error: 'Authentication failed' }, 401);
      }
      previewCredential = token;
    }

    if (!previewCredential) {
      return c.json({ error: 'Authentication failed' }, 401);
    }

    // Set session cookie — host-only (no Domain= attribute) so the browser
    // scopes it to the exact subdomain that served the response. This avoids
    // Chrome rejecting the cookie when Domain=localhost is treated as a public suffix.
    //
    // IMPORTANT: Path MUST be /v1/p/ — matching the combinedAuth middleware cookie
    // path. Using Path=/ would create a SECOND cookie at a different scope, causing
    // both to be sent on /v1/p/* requests and doubling the Cookie header size,
    // which leads to HTTP 431 (Request Header Fields Too Large).
    const encoded = encodeURIComponent(previewCredential);
    c.header(
      'Set-Cookie',
      `${PREVIEW_SESSION_COOKIE}=${encoded}; Path=/v1/p/; HttpOnly; Secure; SameSite=Lax; Max-Age=${PREVIEW_CREDENTIAL_MAX_AGE_SECONDS}`,
      { append: true },
    );

    return c.json({ ok: true, preview_token: previewCredential }, 200);
  },
);

// Also support OPTIONS for CORS preflight. Kept as a raw route — OpenAPI/zod
// doesn't model preflight, and it must return a bodyless 204.
getAuthToken.options('/', (c) => {
  return new Response(null, { status: 204 });
});

export { getAuthToken };
