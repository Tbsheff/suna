import { describe, expect, test } from 'bun:test';

const baseEnv = {
  PATH: process.env.PATH ?? '',
  HOME: process.env.HOME ?? '',
  DATABASE_URL: 'postgres://user:pass@127.0.0.1:5432/kortix',
  INTERNAL_KORTIX_ENV: 'dev',
  SUPABASE_URL: '',
  SUPABASE_SERVICE_ROLE_KEY: '',
  ALLOWED_SANDBOX_PROVIDERS: 'daytona',
  DAYTONA_API_KEY: '',
  DAYTONA_SERVER_URL: '',
  DAYTONA_TARGET: '',
  PLATINUM_API_KEY: '',
  PLATINUM_API_URL: '',
  API_KEY_SECRET: 'test-api-secret',
  TUNNEL_SIGNING_SECRET: 'test-tunnel-secret',
  TAVILY_API_URL: 'https://api.tavily.com',
  SERPER_API_URL: 'https://google.serper.dev',
  APIFY_API_URL: 'https://api.apify.com',
  FIRECRAWL_API_URL: 'https://api.firecrawl.dev',
  REPLICATE_API_URL: 'https://api.replicate.com',
  CONTEXT7_API_URL: 'https://context7.com',
  FREESTYLE_API_URL: 'https://api.freestyle.sh',
  AGENTMAIL_API_URL: 'https://api.agentmail.to/v0',
  RECALL_BASE_URL: 'https://us-west-2.recall.ai/api/v1',
  ELEVENLABS_BASE_URL: 'https://api.elevenlabs.io',
  OPENROUTER_API_URL: 'https://openrouter.ai/api/v1',
  ANTHROPIC_API_URL: 'https://api.anthropic.com/v1',
  OPENAI_API_URL: 'https://api.openai.com/v1',
  XAI_API_URL: 'https://api.x.ai/v1',
  GEMINI_API_URL: 'https://generativelanguage.googleapis.com/v1beta',
  GROQ_API_URL: 'https://api.groq.com/openai/v1',
  FRONTEND_URL: 'http://localhost:3000',
};

const strongBetterAuthSecret = 'better-auth-test-secret-at-least-32-chars';

async function importConfig(env: Record<string, string>) {
  const proc = Bun.spawn({
    cmd: ['bun', '--eval', "await import('./src/config.ts'); console.log('CONFIG_OK')"],
    cwd: process.cwd(),
    env: {
      ...baseEnv,
      ...env,
    },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout, stderr, exitCode };
}

describe('auth provider config boundary', () => {
  test('fresh self-host Better Auth does not fatal-validate Supabase or Daytona envs', async () => {
    const result = await importConfig({
      KORTIX_AUTH_PROVIDER: 'better_auth',
      KORTIX_AUTH_DEPLOYMENT_MODE: 'fresh_self_host',
      SUPABASE_URL: 'not-a-url',
      BETTER_AUTH_URL: 'http://localhost:8008',
      BETTER_AUTH_SECRET: strongBetterAuthSecret,
      BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3000',
      BETTER_AUTH_COOKIE_SAME_SITE: 'lax',
      BETTER_AUTH_COOKIE_SECURE: 'false',
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('CONFIG_OK');
    expect(result.stderr).not.toContain('SUPABASE_URL');
    expect(result.stderr).toContain('DAYTONA_API_KEY');
  });

  test('Supabase provider still requires Supabase envs', async () => {
    const result = await importConfig({
      KORTIX_AUTH_PROVIDER: 'supabase',
      KORTIX_AUTH_DEPLOYMENT_MODE: 'dev',
      DAYTONA_API_KEY: 'daytona-key',
      DAYTONA_SERVER_URL: 'https://daytona.example.test',
      DAYTONA_TARGET: 'local',
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('SUPABASE_URL');
    expect(result.stderr).toContain('SUPABASE_SERVICE_ROLE_KEY');
  });

  test('Supabase provider validates Supabase URL shape only when active', async () => {
    const result = await importConfig({
      KORTIX_AUTH_PROVIDER: 'supabase',
      KORTIX_AUTH_DEPLOYMENT_MODE: 'dev',
      SUPABASE_URL: 'not-a-url',
      SUPABASE_SERVICE_ROLE_KEY: 'supabase-service-role',
      DAYTONA_API_KEY: 'daytona-key',
      DAYTONA_SERVER_URL: 'https://daytona.example.test',
      DAYTONA_TARGET: 'local',
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('SUPABASE_URL');
    expect(result.stderr).toContain('Must be a valid HTTP(S) URL');
  });

  test('Better Auth requires a signing secret with safe minimum length', async () => {
    const result = await importConfig({
      KORTIX_AUTH_PROVIDER: 'better_auth',
      KORTIX_AUTH_DEPLOYMENT_MODE: 'fresh_self_host',
      BETTER_AUTH_URL: 'http://localhost:8008',
      BETTER_AUTH_SECRET: 'too-short',
      BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3000',
      BETTER_AUTH_COOKIE_SAME_SITE: 'lax',
      BETTER_AUTH_COOKIE_SECURE: 'false',
      ALLOWED_SANDBOX_PROVIDERS: 'none',
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('BETTER_AUTH_SECRET');
    expect(result.stderr).toContain('at least 32 characters');
  });

  test('Better Auth remains restricted to fresh self-host mode', async () => {
    const result = await importConfig({
      KORTIX_AUTH_PROVIDER: 'better_auth',
      KORTIX_AUTH_DEPLOYMENT_MODE: 'managed',
      BETTER_AUTH_URL: 'http://localhost:8008',
      BETTER_AUTH_SECRET: strongBetterAuthSecret,
      BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3000',
      BETTER_AUTH_COOKIE_SAME_SITE: 'lax',
      BETTER_AUTH_COOKIE_SECURE: 'false',
      DAYTONA_API_KEY: 'daytona-key',
      DAYTONA_SERVER_URL: 'https://daytona.example.test',
      DAYTONA_TARGET: 'local',
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('Better Auth is currently only enabled for fresh_self_host');
  });
});
