import { describe, expect, mock, test } from 'bun:test';

mock.module('../config', () => ({
  config: {
    API_KEY_SECRET: 'test-api-key-secret-for-preview-credentials',
  },
}));

const { mintPreviewCredential, PREVIEW_CREDENTIAL_PREFIX, verifyPreviewCredential } = await import(
  '../auth/preview-credential'
);

describe('opaque preview credentials', () => {
  test('round-trips a signed preview credential', () => {
    const token = mintPreviewCredential({
      userId: '018f3f2a-4a2b-7b12-9cde-123456789abc',
      sessionId: 'ba-session-1',
    });

    expect(token.startsWith(PREVIEW_CREDENTIAL_PREFIX)).toBe(true);
    expect(verifyPreviewCredential(token)).toMatchObject({
      userId: '018f3f2a-4a2b-7b12-9cde-123456789abc',
      sessionId: 'ba-session-1',
    });
  });

  test('rejects tampered or expired credentials', () => {
    const token = mintPreviewCredential({
      userId: '018f3f2a-4a2b-7b12-9cde-123456789abc',
      maxAgeSeconds: -1,
    });

    expect(verifyPreviewCredential(token)).toBeNull();
    expect(verifyPreviewCredential(`${token.slice(0, -2)}xx`)).toBeNull();
  });
});
