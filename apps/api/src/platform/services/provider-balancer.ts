import { config, type SandboxProviderName } from '../../config';

// Weighted load-balancing of NEW sandboxes across ALLOWED_SANDBOX_PROVIDERS.
// Weights live in kortix.platform_settings under 'provider_distribution' as
// { [provider]: weight } (e.g. { platinum: 70, daytona: 30 }). Unset, empty,
// or all-zero -> fall back to the first enabled provider, so behavior is
// unchanged until an admin configures a split. Single enabled provider -> no DB
// read.
export const PROVIDER_DISTRIBUTION_KEY = 'provider_distribution';
export const SANDBOX_PROVIDERS_UNAVAILABLE_CODE = 'SANDBOX_PROVIDERS_UNAVAILABLE';

export class SandboxProvidersUnavailableError extends Error {
  code = SANDBOX_PROVIDERS_UNAVAILABLE_CODE;

  constructor() {
    super('No sandbox providers are enabled for this deployment');
    this.name = 'SandboxProvidersUnavailableError';
  }
}

let cache: { weights: Record<string, number>; at: number } | null = null;
const TTL_MS = 30_000;

async function loadWeights(): Promise<Record<string, number>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.weights;
  let weights: Record<string, number> = {};
  try {
    const { hasDatabase, db } = await import('../../shared/db');
    if (hasDatabase) {
      const { platformSettings } = await import('@kortix/db');
      const { eq } = await import('drizzle-orm');
      const [row] = await db
        .select({ value: platformSettings.value })
        .from(platformSettings)
        .where(eq(platformSettings.key, PROVIDER_DISTRIBUTION_KEY))
        .limit(1);
      if (row?.value && typeof row.value === 'object') weights = row.value as Record<string, number>;
    }
  } catch {
    /* DB hiccup -> default provider */
  }
  cache = { weights, at: Date.now() };
  return weights;
}

export function invalidateProviderDistributionCache(): void {
  cache = null;
}

/**
 * Pick a provider for a NEW sandbox by configured weights, restricted to enabled
 * providers. No/zero weights -> first enabled provider. Callers that need a
 * specific runtime pass an explicit provider and never call this.
 */
export async function selectProvider(): Promise<SandboxProviderName> {
  const allowed = config.ALLOWED_SANDBOX_PROVIDERS.filter((provider) =>
    config.isProviderEnabled(provider),
  );
  if (allowed.length === 0) throw new SandboxProvidersUnavailableError();
  if (allowed.length === 1) return allowed[0];
  const weights = await loadWeights();
  const entries = allowed.map((p) => [p, Math.max(0, Number(weights[p] ?? 0))] as const);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return allowed[0];
  let r = Math.random() * total;
  for (const [p, w] of entries) {
    r -= w;
    if (r < 0) return p;
  }
  return allowed[0];
}
