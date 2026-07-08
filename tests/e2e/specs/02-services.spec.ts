import { test, expect } from '@playwright/test';

const frontendUrl = process.env.E2E_BASE_URL || 'http://localhost:13737';
const apiUrl = process.env.E2E_API_URL || 'http://localhost:13738/v1';

test.describe('02 — Services respond on correct ports', () => {
  test('Frontend responds on :13737', async () => {
    const res = await fetch(`${frontendUrl}/auth`);
    expect(res.status).toBe(200);
  });

  test('API health check passes on :13738', async () => {
    const res = await fetch(`${apiUrl}/health`);
    expect(res.status).toBe(200);
  });

  test('API install-status endpoint works', async () => {
    const res = await fetch(`${apiUrl}/setup/install-status`);
    expect(res.status).toBe(200);
  });

  test('Better Auth sign-in endpoint is mounted under the API', async () => {
    const res = await fetch(`${apiUrl}/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing@example.test', password: 'missing-password' }),
    });
    expect([400, 401, 403, 422]).toContain(res.status);
  });
});
