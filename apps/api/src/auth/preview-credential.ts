import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config';

export const PREVIEW_SESSION_COOKIE = '__preview_session';
export const PREVIEW_CREDENTIAL_PREFIX = 'kortix_preview_';
export const PREVIEW_CREDENTIAL_MAX_AGE_SECONDS = 3600;

type PreviewCredentialPayload = {
  v: 1;
  kind: 'preview_session';
  userId: string;
  sessionId: string;
  exp: number;
};

export type VerifiedPreviewCredential = {
  userId: string;
  sessionId: string;
  expiresAt: number;
};

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function sign(body: string): string {
  return createHmac('sha256', config.API_KEY_SECRET).update(body).digest('base64url');
}

export function mintPreviewCredential(args: {
  userId: string;
  sessionId?: string;
  maxAgeSeconds?: number;
}): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const maxAgeSeconds = args.maxAgeSeconds ?? PREVIEW_CREDENTIAL_MAX_AGE_SECONDS;
  const payload: PreviewCredentialPayload = {
    v: 1,
    kind: 'preview_session',
    userId: args.userId,
    sessionId: args.sessionId ?? `preview:${args.userId}:${nowSeconds}`,
    exp: nowSeconds + maxAgeSeconds,
  };
  const body = base64url(JSON.stringify(payload));
  return `${PREVIEW_CREDENTIAL_PREFIX}${body}.${sign(body)}`;
}

export function verifyPreviewCredential(token: string): VerifiedPreviewCredential | null {
  if (!token.startsWith(PREVIEW_CREDENTIAL_PREFIX)) return null;

  const rest = token.slice(PREVIEW_CREDENTIAL_PREFIX.length);
  const dot = rest.lastIndexOf('.');
  if (dot <= 0) return null;

  const body = rest.slice(0, dot);
  const signature = rest.slice(dot + 1);
  const expected = sign(body);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  let payload: PreviewCredentialPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (
    payload.v !== 1 ||
    payload.kind !== 'preview_session' ||
    typeof payload.userId !== 'string' ||
    typeof payload.sessionId !== 'string' ||
    typeof payload.exp !== 'number' ||
    payload.exp <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  return {
    userId: payload.userId,
    sessionId: payload.sessionId,
    expiresAt: payload.exp,
  };
}
