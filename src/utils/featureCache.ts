import { prisma } from '../config/prisma';

const CACHE_TTL_MS = 60_000; // 60-second safety net

interface CacheEntry {
  keys: Set<string>;
  expiresAt: number;
}

// In-memory cache keyed by planId.
// NOTE: With multiple server instances this cache must move to Redis,
// and invalidation needs pub/sub or a short TTL.
const cache = new Map<string, CacheEntry>();

export async function getEnabledFeatureKeys(planId: string): Promise<Set<string>> {
  const now = Date.now();
  const cached = cache.get(planId);

  if (cached && cached.expiresAt > now) {
    return cached.keys;
  }

  const planFeatures = await prisma.planFeature.findMany({
    where: { planId, enabled: true },
    include: { feature: { select: { key: true } } },
  });

  const keys = new Set(planFeatures.map((pf) => pf.feature.key));
  cache.set(planId, {
    keys,
    expiresAt: now + CACHE_TTL_MS,
  });

  return keys;
}

export function invalidatePlan(planId: string): void {
  cache.delete(planId);
}

export function clearFeatureCache(): void {
  cache.clear();
}
