import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';

function containerRunning(name: string): boolean {
  try {
    const out = execFileSync('docker', ['ps', '--format', '{{.Names}}', '--filter', `name=${name}`], {
      encoding: 'utf8',
      timeout: 10_000,
    });
    return out.trim().includes(name);
  } catch {
    return false;
  }
}

const composeProjectName = process.env.E2E_COMPOSE_PROJECT_NAME;

function composeContainer(serviceName: string, legacyName: string): string {
  return composeProjectName ? `${composeProjectName}-${serviceName}-1` : legacyName;
}

test.describe('01 — Docker containers are running', () => {
  test('frontend container is up', () => {
    expect(containerRunning(composeContainer('frontend', 'kortix-frontend'))).toBe(true);
  });

  test('API container is up', () => {
    expect(containerRunning(composeContainer('kortix-api', 'kortix-kortix-api'))).toBe(true);
  });

  test('Postgres container is up', () => {
    expect(containerRunning(composeContainer('postgres', 'kortix-postgres'))).toBe(true);
  });

  test('Supabase Auth container is not part of fresh self-host', () => {
    expect(containerRunning(composeContainer('supabase-auth', 'kortix-supabase-auth'))).toBe(false);
  });

  test('Supabase Kong container is not part of fresh self-host', () => {
    expect(containerRunning(composeContainer('supabase-kong', 'kortix-supabase-kong'))).toBe(false);
  });

  test('Sandbox container is up', () => {
    expect(containerRunning('kortix-sandbox')).toBe(true);
  });
});
