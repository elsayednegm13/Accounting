/**
 * Lightweight client-side Query Cache providing:
 * 1) In-Flight Request Deduplication — concurrent identical GET calls (including React StrictMode
 *    double-invocations) share a single HTTP request and resolve together.
 * 2) Short Smart TTL Cache (30-60s) for reference datasets with automatic scope invalidation
 *    upon mutations (POST / PUT / PATCH / DELETE), logout, or tenant switching.
 */

export interface QueryCacheEntry<T = unknown> {
  value: T;
  expiresAt: number;
  scope: string;
}

export interface QueryFetchOptions {
  /** Cache lifetime in milliseconds. Pass 0 for in-flight deduplication only (no TTL caching). */
  ttlMs?: number;
  /** Skip reading cached TTL value and force a fresh network request. */
  bypassCache?: boolean;
  /** Optional logical scope key (e.g. "/api/v1/tenant/branches") for targeted invalidation. */
  scope?: string;
}

export interface QueryCacheInstance {
  getOrFetch<T>(key: string, fetcher: () => Promise<T>, options?: QueryFetchOptions): Promise<T>;
  invalidate(scopeOrPrefix?: string): void;
  invalidateMatching(prefixes: ReadonlyArray<string>): void;
  clear(): void;
  size(): number;
  inFlightSize(): number;
}

export interface CreateQueryCacheOptions {
  defaultTtlMs?: number;
  maxEntries?: number;
}

const REFERENCE_TTL_MS = 45_000;

const REFERENCE_PATH_PATTERNS: ReadonlyArray<RegExp> = [
  /\/branches(\?|$)/,
  /\/accounting\/accounts(\?|$)/,
  /\/accounting\/tax-rates(\?|$)/,
  /\/accounting\/treasury(\?|$)/,
  /\/accounting\/cost-centers(\?|$)/,
  /\/operations\/contacts(\?|$)/,
  /\/operations\/items(\?|$)/,
  /\/operations\/item-categories(\?|$)/,
  /\/operations\/modifier-groups(\?|$)/,
  /\/roles(\?|$)/,
  /\/permissions(\?|$)/,
  /\/plans(\?|$)/,
  /\/payment-gateways(\?|$)/,
];

/**
 * Determine the recommended TTL for a GET endpoint path.
 * Reference lists get a 45-second TTL; transactional/live endpoints use 0ms (in-flight dedup only).
 */
export function resolveSmartTtlMs(path: string): number {
  for (const pattern of REFERENCE_PATH_PATTERNS) {
    if (pattern.test(path)) {
      return REFERENCE_TTL_MS;
    }
  }
  return 0;
}

/**
 * Derive the resource scope prefix for automatic cache invalidation when a mutation hits `path`.
 */
export function extractMutationScope(path: string): string {
  const clean = path.split('?')[0] ?? path;
  const segments = clean.split('/').filter(Boolean);
  // Keep up to 4 segments for tenant sub-modules (e.g. /api/v1/tenant/operations/items -> /api/v1/tenant/operations/items)
  // and strip trailing UUID/ID segments so mutating /items/{id} invalidates /items list queries.
  const withoutIds = segments.filter(
    (seg) =>
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg) &&
      !/^\d+$/.test(seg)
  );
  // Strip known action suffixes (post, reverse, approve, receive, mark-paid, void, etc.)
  const actionSuffixes = new Set([
    'post',
    'reverse',
    'approve',
    'cancel',
    'receive',
    'ship',
    'complete',
    'void',
    'mark-paid',
    'send-email',
    'reply',
    'read',
    'read-all',
    'convert',
    'convert-to-invoice',
    'apply-template',
    'transfer',
    'movements',
    'lines',
    'batches',
    'variants',
    'components',
  ]);
  while (withoutIds.length > 2 && actionSuffixes.has(withoutIds[withoutIds.length - 1] ?? '')) {
    withoutIds.pop();
  }
  return `/${withoutIds.join('/')}`;
}

export function createQueryCache(config: CreateQueryCacheOptions = {}): QueryCacheInstance {
  const defaultTtlMs = config.defaultTtlMs ?? 0;
  const maxEntries = config.maxEntries ?? 250;

  const entries = new Map<string, QueryCacheEntry>();
  const inFlight = new Map<string, { promise: Promise<unknown>; gen: number }>();
  let generation = 0;

  const pruneExpired = (): void => {
    const now = Date.now();
    for (const [k, entry] of entries.entries()) {
      if (entry.expiresAt <= now) {
        entries.delete(k);
      }
    }
    if (entries.size > maxEntries) {
      const excess = entries.size - maxEntries;
      let removed = 0;
      for (const k of entries.keys()) {
        entries.delete(k);
        removed += 1;
        if (removed >= excess) break;
      }
    }
  };

  const getOrFetch = <T>(
    key: string,
    fetcher: () => Promise<T>,
    options: QueryFetchOptions = {}
  ): Promise<T> => {
    const ttlMs = options.ttlMs ?? defaultTtlMs;
    const bypassCache = Boolean(options.bypassCache);
    const scope = options.scope ?? key;

    if (!bypassCache && ttlMs > 0) {
      const existing = entries.get(key);
      if (existing && existing.expiresAt > Date.now()) {
        return Promise.resolve(existing.value as T);
      }
      if (existing) {
        entries.delete(key);
      }
    }

    const pending = inFlight.get(key);
    if (pending && pending.gen === generation && !bypassCache) {
      return pending.promise as Promise<T>;
    }

    const requestGen = generation;
    let rawPromise: Promise<T>;
    try {
      rawPromise = Promise.resolve(fetcher());
    } catch (syncErr) {
      rawPromise = Promise.reject(syncErr);
    }

    const promise = rawPromise
      .then((result) => {
        if (ttlMs > 0 && requestGen === generation) {
          pruneExpired();
          entries.set(key, {
            value: result,
            expiresAt: Date.now() + ttlMs,
            scope,
          });
        }
        return result;
      })
      .finally(() => {
        if (inFlight.get(key)?.promise === promise) {
          inFlight.delete(key);
        }
      });

    inFlight.set(key, { promise, gen: requestGen });
    return promise;
  };

  const invalidate = (scopeOrPrefix?: string): void => {
    if (!scopeOrPrefix) {
      generation += 1;
      entries.clear();
      return;
    }
    for (const [k, entry] of entries.entries()) {
      if (k.includes(scopeOrPrefix) || entry.scope.includes(scopeOrPrefix)) {
        entries.delete(k);
      }
    }
  };

  const invalidateMatching = (prefixes: ReadonlyArray<string>): void => {
    if (prefixes.length === 0) {
      return;
    }
    for (const [k, entry] of entries.entries()) {
      if (prefixes.some((p) => k.includes(p) || entry.scope.includes(p))) {
        entries.delete(k);
      }
    }
  };

  const clear = (): void => {
    generation += 1;
    entries.clear();
  };

  return {
    getOrFetch,
    invalidate,
    invalidateMatching,
    clear,
    size: () => entries.size,
    inFlightSize: () => inFlight.size,
  };
}
