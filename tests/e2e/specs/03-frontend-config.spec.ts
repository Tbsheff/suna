import { test, expect } from '@playwright/test';

const frontendUrl = process.env.E2E_BASE_URL || 'http://localhost:13737';
const apiUrl = process.env.E2E_API_URL || 'http://localhost:13738/v1';

test.describe('03 — Frontend runtime configuration', () => {
  test('runtime config selects fresh Better Auth', async () => {
    const res = await fetch(`${frontendUrl}/auth`);
    const html = await res.text();

    const configMatch = html.match(/__KORTIX_RUNTIME_CONFIG=({[^;]+})/);
    expect(configMatch).toBeTruthy();

    const config = JSON.parse(configMatch![1]);
    expect(config.AUTH_PROVIDER).toBe('better_auth');
    expect(config.AUTH_DEPLOYMENT_MODE).toBe('fresh_self_host');
  });

  test('runtime config has correct backend URL (not :8008)', async () => {
    const res = await fetch(`${frontendUrl}/auth`);
    const html = await res.text();

    const configMatch = html.match(/__KORTIX_RUNTIME_CONFIG=({[^;]+})/);
    expect(configMatch).toBeTruthy();

    const config = JSON.parse(configMatch![1]);
    expect(config.BACKEND_URL).toBe(apiUrl);
  });

  test('fresh Better Auth runtime does not require Supabase public auth env', async () => {
    const res = await fetch(`${frontendUrl}/auth`);
    const html = await res.text();

    expect(html).not.toContain('local-build-placeholder-anon-key');
    expect(html).not.toContain('placeholder.supabase.co');

    const configMatch = html.match(/__KORTIX_RUNTIME_CONFIG=({[^;]+})/);
    const config = JSON.parse(configMatch![1]);
    expect(config.SUPABASE_URL ?? '').toBe('');
    expect(config.SUPABASE_ANON_KEY ?? '').toBe('');
  });

  test('no dev Supabase URLs leaked (127.0.0.1:54321)', async () => {
    const res = await fetch(`${frontendUrl}/auth`);
    const html = await res.text();

    expect(html).not.toContain('127.0.0.1:54321');
    expect(html).not.toContain('localhost:54321');
  });
});
