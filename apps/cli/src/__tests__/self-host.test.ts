import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'bun:test';

const CLI_ROOT = resolve(import.meta.dir, '..', '..');
const CLI_ENTRY = join(CLI_ROOT, 'src', 'index.ts');

let homeDir: string | null = null;

async function runCli(args: string[]) {
  homeDir = mkdtempSync(join(tmpdir(), 'kortix-self-host-test-'));
  const proc = Bun.spawn({
    cmd: [process.execPath, CLI_ENTRY, ...args],
    env: {
      ...process.env,
      HOME: homeDir,
      KORTIX_NO_UPDATE_CHECK: '1',
      NO_COLOR: '1',
      FORCE_COLOR: '0',
      KORTIX_DISABLE_SANDBOX_ENV_FILE: '1',
    },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [code, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code, stdout, stderr, homeDir };
}

function readInstanceFile(instance: string, file: string): string {
  if (!homeDir) throw new Error('missing test home');
  return readFileSync(join(homeDir, '.config', 'kortix', 'self-host', instance, file), 'utf8');
}

afterEach(() => {
  if (homeDir) {
    rmSync(homeDir, { recursive: true, force: true });
    homeDir = null;
  }
});

describe('kortix self-host generator', () => {
  test('generates fresh Postgres + Better Auth config without Supabase runtime services', async () => {
    const instance = 'freshauth';
    const result = await runCli(['self-host', 'init', '--instance', instance, '--yes', '--tag', 'test']);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Self-host config created');
    expect(result.stdout).not.toContain('Supabase');

    const env = readInstanceFile(instance, '.env');
    expect(env).toContain('KORTIX_AUTH_PROVIDER=better_auth');
    expect(env).toContain('KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host');
    expect(env).toContain('KORTIX_PUBLIC_AUTH_PROVIDER=better_auth');
    expect(env).toContain('KORTIX_PUBLIC_AUTH_DEPLOYMENT_MODE=fresh_self_host');
    expect(env).toContain('BETTER_AUTH_BROWSER_API_AUTH_MODE=cookie');
    expect(env).toContain('BETTER_AUTH_PREVIEW_CREDENTIAL_MODE=opaque_preview_session');
    expect(env).toContain('API_KEY_SECRET=');
    expect(env).toContain('ALLOWED_SANDBOX_PROVIDERS=none');
    expect(env).not.toContain('SUPABASE_PUBLIC_URL=');
    expect(env).not.toContain('SUPABASE_ANON_KEY=');
    expect(env).not.toContain('SUPABASE_SERVICE_ROLE_KEY=');

    const compose = readInstanceFile(instance, 'docker-compose.yml');
    expect(compose).toContain('postgres:');
    expect(compose).toContain('image: postgres:16-alpine');
    expect(compose).toContain('command: ["bun", "/app/packages/db/scripts/migrate.ts", "up"]');
    expect(compose).toContain('KORTIX_PUBLIC_AUTH_PROVIDER: ${KORTIX_PUBLIC_AUTH_PROVIDER}');
    expect(compose).toContain('DATABASE_URL: postgresql://postgres:${POSTGRES_PASSWORD}@postgres:5432/postgres');
    expect(compose).not.toContain('supabase-db:');
    expect(compose).not.toContain('supabase-auth:');
    expect(compose).not.toContain('supabase-rest:');
    expect(compose).not.toContain('supabase-kong:');
    expect(compose).not.toContain('SUPABASE_');
    expect(compose).not.toContain('GOTRUE_');
    expect(compose).not.toContain('PGRST_');

    const dbInit = readInstanceFile(instance, join('volumes', 'db', 'kortix.sql'));
    expect(dbInit).toContain('CREATE SCHEMA IF NOT EXISTS kortix;');
    expect(dbInit).not.toContain('pg_net');
    expect(dbInit).not.toContain('supabase_auth_admin');
  });
});
