/**
 * Auth fixture seam — the one place ke2e drops below the Kortix API to create
 * synthetic users and obtain a request credential. Fresh self-host uses Better
 * Auth HTTP endpoints and cookie-backed PAT minting; legacy Supabase remains
 * available only when KE2E_AUTH_PROVIDER=supabase is selected explicitly.
 */
import type { Env } from "../core/env";
import { createRequire } from "node:module";

const AUTH_TIMEOUT_MS = Number(process.env.KE2E_AUTH_TIMEOUT_MS ?? process.env.KE2E_SUPABASE_TIMEOUT_MS ?? 15_000);
const require = createRequire(import.meta.url);

async function authFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(AUTH_TIMEOUT_MS) });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error(
        `Auth request timed out after ${AUTH_TIMEOUT_MS}ms: ${url} — is KE2E_API_URL reachable from CI?`,
      );
    }
    throw new Error(`Auth request failed: ${url} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

function cookieHeader(setCookie: string | null): string {
  if (!setCookie) return "";
  return setCookie
    .split(/,(?=\s*[^;,]+=)/)
    .map((part) => part.trim().split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
}

function extractBearer(body: Record<string, unknown>): string | null {
  const candidates = [
    body.token,
    body.access_token,
    body.accessToken,
    (body.session as Record<string, unknown> | undefined)?.token,
    (body.session as Record<string, unknown> | undefined)?.access_token,
    (body.session as Record<string, unknown> | undefined)?.accessToken,
  ];
  return candidates.find((value): value is string => typeof value === "string" && value.length > 0) ?? null;
}

async function withPg<T>(connectionString: string, fn: (client: any) => Promise<T>): Promise<T> {
  const local = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
  const { Client } = require("pg") as any;
  const client = new Client({ connectionString, ssl: local ? false : true });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function deleteBetterAuthTestUser(env: Env, userId: string): Promise<void> {
  if (!env.databaseUrl) {
    throw new Error("Better Auth test user cleanup requires KE2E_DATABASE_URL");
  }

  await withPg(env.databaseUrl, async (client) => {
    const { rows } = await client.query(
      'SELECT email FROM better_auth."user" WHERE id = $1',
      [userId],
    );
    const email = rows[0]?.email as string | undefined;
    if (!email) return;
    if (!email.endsWith(`@${env.testEmailDomain}`)) {
      throw new Error(`Refusing to delete non-test Better Auth user ${userId} (${email})`);
    }

    await client.query("BEGIN");
    try {
      await client.query("DELETE FROM kortix.account_tokens WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM kortix.account_members WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM kortix.accounts WHERE account_id = $1", [userId]);
      await client.query('DELETE FROM better_auth."user" WHERE id = $1', [userId]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  });
}

export async function passwordGrant(env: Env, email: string, password: string): Promise<string> {
  if (env.authProvider === "better_auth") {
    const res = await authFetch(`${env.apiUrl}/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error(`Better Auth sign-in failed for ${email}: ${res.status} ${await res.text()}`);
    const body = (await res.json()) as Record<string, unknown>;
    const bearer = extractBearer(body);
    if (bearer) return bearer;

    const cookie = cookieHeader(res.headers.get("set-cookie"));
    if (!cookie) throw new Error(`Better Auth sign-in for ${email} did not return a bearer or cookie`);
    const tokenRes = await authFetch(`${env.apiUrl}/accounts/tokens`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ name: `ke2e-${email}-${Date.now()}`.slice(0, 80) }),
    });
    if (!tokenRes.ok) throw new Error(`Better Auth PAT mint failed for ${email}: ${tokenRes.status} ${await tokenRes.text()}`);
    const tokenBody = (await tokenRes.json()) as { secret_key?: string; token?: string };
    const token = tokenBody.secret_key ?? tokenBody.token;
    if (!token) throw new Error(`Better Auth PAT mint returned no token for ${email}`);
    return token;
  }

  if (!env.supabaseAnonKey) throw new Error("KE2E_SUPABASE_ANON_KEY required for password grant");
  const res = await authFetch(`${env.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.supabaseAnonKey, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`password grant failed for ${email}: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export interface AdminUser {
  id: string;
  email: string;
}

export async function adminCreateUser(env: Env, email: string, password: string): Promise<AdminUser> {
  if (env.authProvider === "better_auth") {
    const res = await authFetch(`${env.apiUrl}/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email, password, name: email.split("@")[0] || email }),
    });
    if (!res.ok) throw new Error(`Better Auth sign-up ${email} failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { user?: AdminUser } & AdminUser;
    const user = data.user ?? data;
    if (!user.id) throw new Error(`Better Auth sign-up ${email} returned no user id`);
    return { id: user.id, email: user.email ?? email };
  }

  if (!env.supabaseServiceRoleKey || !env.supabaseAnonKey) {
    throw new Error("Supabase service-role + anon keys required to create test users");
  }
  const res = await authFetch(`${env.supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: env.supabaseAnonKey,
      authorization: `Bearer ${env.supabaseServiceRoleKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`admin create user ${email} failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { id: string; email: string };
  return { id: data.id, email: data.email ?? email };
}

export async function adminDeleteUser(env: Env, userId: string): Promise<void> {
  if (env.authProvider === "better_auth") {
    await deleteBetterAuthTestUser(env, userId);
    return;
  }
  if (!env.supabaseServiceRoleKey || !env.supabaseAnonKey) return;
  const res = await authFetch(`${env.supabaseUrl}/auth/v1/admin/users/${userId}`, {
    method: "DELETE",
    headers: {
      apikey: env.supabaseAnonKey,
      authorization: `Bearer ${env.supabaseServiceRoleKey}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`admin delete user ${userId} failed: ${res.status} ${(await res.text()).slice(0, 160)}`);
  }
}
