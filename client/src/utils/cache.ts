/**
 * Lightweight, non-bloating browser cache layer for TBO Forward.
 * - O(1) in-memory LRU for zero-parse repeat hits during active work
 * - Deferred (idle-scheduled) bounded persistence in sessionStorage / localStorage
 * - Stale-While-Revalidate (SWR) lookups + AbortSignal-safe in-flight coalescing
 * - Namespace invalidation on mutations & full purge on logout
 */

export type CacheNamespace = 'auth' | 'optimization' | 'discovery' | 'wash' | 'telemetry';
export type PersistMode = 'none' | 'session' | 'local';

interface NamespacePolicy {
  persist: PersistMode;
  freshTtlMs: number;
  staleTtlMs: number;
  maxMemoryEntries: number;
  maxPersistEntries: number;
  maxPersistBytes: number;
  scoped: boolean;
}

interface CacheEnvelope<T> {
  keyHash: string;
  savedAt: number;
  expiresAt: number;
  data: T;
}

interface MemoryEntry<T> {
  namespace: CacheNamespace;
  scope: string;
  keyHash: string;
  savedAt: number;
  freshUntil: number;
  staleUntil: number;
  data: T;
}

export interface CacheLookupResult<T> {
  status: 'fresh' | 'stale' | 'miss';
  data?: T;
  ageMs?: number;
}

const STORAGE_PREFIX = 'tbo-cache:v1:';
const TOKEN_KEY = 'tbo-session-token';

const NAMESPACE_POLICIES: Record<CacheNamespace, NamespacePolicy> = {
  auth: {
    persist: 'session',
    freshTtlMs: 3 * 60_000,
    staleTtlMs: 15 * 60_000,
    maxMemoryEntries: 4,
    maxPersistEntries: 2,
    maxPersistBytes: 4_096,
    scoped: false,
  },
  optimization: {
    persist: 'local',
    freshTtlMs: 90_000,
    staleTtlMs: 30 * 60_000,
    maxMemoryEntries: 10,
    maxPersistEntries: 1,
    maxPersistBytes: 180_000,
    scoped: true,
  },
  discovery: {
    persist: 'local',
    freshTtlMs: 15 * 60_000,
    staleTtlMs: 60 * 60_000,
    maxMemoryEntries: 8,
    maxPersistEntries: 4,
    maxPersistBytes: 240_000,
    scoped: true,
  },
  wash: {
    persist: 'none',
    freshTtlMs: 5 * 60_000,
    staleTtlMs: 15 * 60_000,
    maxMemoryEntries: 24,
    maxPersistEntries: 0,
    maxPersistBytes: 0,
    scoped: true,
  },
  telemetry: {
    persist: 'none',
    freshTtlMs: 2 * 60_000,
    staleTtlMs: 10 * 60_000,
    maxMemoryEntries: 2,
    maxPersistEntries: 0,
    maxPersistBytes: 0,
    scoped: true,
  },
};

const memoryCache = new Map<string, MemoryEntry<unknown>>();
const inflightRequests = new Map<
  string,
  {
    promise: Promise<unknown>;
    controller: AbortController;
    subscribers: number;
  }
>();

interface PendingPersistJob {
  mode: 'session' | 'local';
  storageKey: string;
  namespace: CacheNamespace;
  maxPersistEntries: number;
  maxPersistBytes: number;
  payload: CacheEnvelope<unknown>;
}

const pendingPersistQueue = new Map<string, PendingPersistJob>();
let persistScheduled = false;

/** Fast 32-bit FNV-1a hash so keys never embed raw tokens or huge JSON strings. */
export function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Deterministic canonical serialization for cache key generation. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function getStorage(mode: PersistMode): Storage | null {
  if (typeof window === 'undefined' || mode === 'none') return null;
  try {
    return mode === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function getActiveScope(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    const token = window.localStorage.getItem(TOKEN_KEY);
    return token ? hashString(token) : 'anon';
  } catch {
    return 'anon';
  }
}

function resolveScope(namespace: CacheNamespace): string {
  return NAMESPACE_POLICIES[namespace].scoped ? getActiveScope() : 'global';
}

function buildMemoryKey(namespace: CacheNamespace, scope: string, keyHash: string): string {
  return `${namespace}:${scope}:${keyHash}`;
}

function buildStorageKey(namespace: CacheNamespace, scope: string, slotKey: string): string {
  return `${STORAGE_PREFIX}${namespace}:${scope}:${slotKey}`;
}

function trimMemoryNamespace(namespace: CacheNamespace, maxEntries: number): void {
  const keysInNs: string[] = [];
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.namespace === namespace) {
      keysInNs.push(k);
    }
  }
  while (keysInNs.length > maxEntries) {
    const oldest = keysInNs.shift();
    if (oldest) memoryCache.delete(oldest);
  }
}

function listStorageKeysForPrefix(storage: Storage, prefix: string): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && key.startsWith(prefix)) {
      keys.push(key);
    }
  }
  return keys;
}

function pruneNamespaceStorage(
  storage: Storage,
  namespace: CacheNamespace,
  maxEntries: number,
): void {
  const nsPrefix = `${STORAGE_PREFIX}${namespace}:`;
  const matching = listStorageKeysForPrefix(storage, nsPrefix);
  if (matching.length <= maxEntries) return;

  const dated = matching.map((k) => {
    try {
      const parsed = JSON.parse(storage.getItem(k) || '{}') as Partial<CacheEnvelope<unknown>>;
      return { key: k, savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0 };
    } catch {
      return { key: k, savedAt: 0 };
    }
  });
  dated.sort((a, b) => a.savedAt - b.savedAt);
  const excess = dated.length - maxEntries;
  for (let i = 0; i < excess; i += 1) {
    storage.removeItem(dated[i].key);
  }
}

function evictAnyOldestCacheEntry(storage: Storage): boolean {
  const keys = listStorageKeysForPrefix(storage, STORAGE_PREFIX);
  if (keys.length === 0) return false;
  let oldestKey = keys[0];
  let oldestTs = Number.POSITIVE_INFINITY;
  for (const k of keys) {
    try {
      const parsed = JSON.parse(storage.getItem(k) || '{}') as Partial<CacheEnvelope<unknown>>;
      const ts = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
      if (ts < oldestTs) {
        oldestTs = ts;
        oldestKey = k;
      }
    } catch {
      oldestKey = k;
      break;
    }
  }
  storage.removeItem(oldestKey);
  return true;
}

function flushPersistQueue(): void {
  persistScheduled = false;
  if (pendingPersistQueue.size === 0) return;

  const jobs = [...pendingPersistQueue.values()];
  pendingPersistQueue.clear();

  for (const job of jobs) {
    const storage = getStorage(job.mode);
    if (!storage) continue;

    let serialized = '';
    try {
      serialized = JSON.stringify(job.payload);
    } catch {
      continue;
    }

    // Strict anti-bloat byte cap per entry
    if (serialized.length > job.maxPersistBytes) {
      continue;
    }

    try {
      storage.setItem(job.storageKey, serialized);
      pruneNamespaceStorage(storage, job.namespace, job.maxPersistEntries);
    } catch {
      // Handle QuotaExceededError cleanly by freeing oldest cached entries once
      if (evictAnyOldestCacheEntry(storage)) {
        try {
          storage.setItem(job.storageKey, serialized);
        } catch {
          // Ignore silently if browser storage is full or disabled
        }
      }
    }
  }
}

function schedulePersistWrite(job: PendingPersistJob): void {
  pendingPersistQueue.set(job.storageKey, job);
  if (persistScheduled || typeof window === 'undefined') return;
  persistScheduled = true;

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => flushPersistQueue(), { timeout: 250 });
  } else {
    window.setTimeout(flushPersistQueue, 16);
  }
}

export function readCacheEntry<T>(
  namespace: CacheNamespace,
  rawKey: string,
  persistSlot?: string,
): CacheLookupResult<T> {
  const policy = NAMESPACE_POLICIES[namespace];
  const scope = resolveScope(namespace);
  const keyHash = hashString(rawKey);
  const memKey = buildMemoryKey(namespace, scope, keyHash);
  const now = Date.now();

  const memHit = memoryCache.get(memKey);
  if (memHit) {
    if (now > memHit.staleUntil) {
      memoryCache.delete(memKey);
    } else {
      // Refresh LRU position
      memoryCache.delete(memKey);
      memoryCache.set(memKey, memHit);
      return {
        status: now <= memHit.freshUntil ? 'fresh' : 'stale',
        data: memHit.data as T,
        ageMs: now - memHit.savedAt,
      };
    }
  }

  const storage = getStorage(policy.persist);
  if (!storage) {
    return { status: 'miss' };
  }

  const slotKey = persistSlot ?? keyHash;
  const storageKey = buildStorageKey(namespace, scope, slotKey);
  const rawStored = storage.getItem(storageKey);
  if (!rawStored) {
    return { status: 'miss' };
  }

  try {
    const parsed = JSON.parse(rawStored) as CacheEnvelope<T>;
    if (!parsed || parsed.keyHash !== keyHash || typeof parsed.savedAt !== 'number') {
      return { status: 'miss' };
    }
    if (now > parsed.expiresAt) {
      storage.removeItem(storageKey);
      return { status: 'miss' };
    }
    const ageMs = Math.max(0, now - parsed.savedAt);
    // Promote valid disk hit into memory LRU
    memoryCache.set(memKey, {
      namespace,
      scope,
      keyHash,
      savedAt: parsed.savedAt,
      freshUntil: parsed.savedAt + policy.freshTtlMs,
      staleUntil: parsed.expiresAt,
      data: parsed.data,
    });
    trimMemoryNamespace(namespace, policy.maxMemoryEntries);
    return {
      status: ageMs <= policy.freshTtlMs ? 'fresh' : 'stale',
      data: parsed.data,
      ageMs,
    };
  } catch {
    storage.removeItem(storageKey);
    return { status: 'miss' };
  }
}

export function writeCacheEntry<T>(
  namespace: CacheNamespace,
  rawKey: string,
  data: T,
  persistSlot?: string,
): void {
  const policy = NAMESPACE_POLICIES[namespace];
  const scope = resolveScope(namespace);
  const keyHash = hashString(rawKey);
  const memKey = buildMemoryKey(namespace, scope, keyHash);
  const now = Date.now();

  memoryCache.delete(memKey);
  memoryCache.set(memKey, {
    namespace,
    scope,
    keyHash,
    savedAt: now,
    freshUntil: now + policy.freshTtlMs,
    staleUntil: now + policy.staleTtlMs,
    data,
  });
  trimMemoryNamespace(namespace, policy.maxMemoryEntries);

  if (policy.persist !== 'none') {
    const slotKey = persistSlot ?? keyHash;
    const storageKey = buildStorageKey(namespace, scope, slotKey);
    schedulePersistWrite({
      mode: policy.persist,
      storageKey,
      namespace,
      maxPersistEntries: policy.maxPersistEntries,
      maxPersistBytes: policy.maxPersistBytes,
      payload: {
        keyHash,
        savedAt: now,
        expiresAt: now + policy.staleTtlMs,
        data,
      },
    });
  }
}

/**
 * Deduplicates identical concurrent fetches without letting one aborted caller
 * break another active caller waiting on the same shared request.
 */
export function coalesceInFlight<T>(
  inflightKey: string,
  fetcher: (sharedSignal: AbortSignal) => Promise<T>,
  callerSignal?: AbortSignal,
): Promise<T> {
  if (callerSignal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }

  let entry = inflightRequests.get(inflightKey);
  if (!entry) {
    const controller = new AbortController();
    const promise = fetcher(controller.signal).finally(() => {
      inflightRequests.delete(inflightKey);
    });
    entry = { promise, controller, subscribers: 0 };
    inflightRequests.set(inflightKey, entry);
  }

  entry.subscribers += 1;

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      if (entry) {
        entry.subscribers -= 1;
        if (entry.subscribers <= 0) {
          entry.controller.abort();
          inflightRequests.delete(inflightKey);
        }
      }
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    callerSignal?.addEventListener('abort', onAbort, { once: true });

    (entry.promise as Promise<T>).then(
      (value) => {
        if (settled) return;
        settled = true;
        callerSignal?.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        callerSignal?.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

export function invalidateNamespaces(namespaces: CacheNamespace[]): void {
  const nsSet = new Set<CacheNamespace>(namespaces);

  for (const [k, entry] of memoryCache.entries()) {
    if (nsSet.has(entry.namespace)) {
      memoryCache.delete(k);
    }
  }

  for (const [k, job] of pendingPersistQueue.entries()) {
    if (nsSet.has(job.namespace)) {
      pendingPersistQueue.delete(k);
    }
  }

  for (const mode of ['session', 'local'] as const) {
    const storage = getStorage(mode);
    if (!storage) continue;
    for (const ns of nsSet) {
      const prefix = `${STORAGE_PREFIX}${ns}:`;
      for (const k of listStorageKeysForPrefix(storage, prefix)) {
        storage.removeItem(k);
      }
    }
  }
}

export function clearAllCaches(): void {
  memoryCache.clear();
  pendingPersistQueue.clear();
  for (const mode of ['session', 'local'] as const) {
    const storage = getStorage(mode);
    if (!storage) continue;
    for (const k of listStorageKeysForPrefix(storage, STORAGE_PREFIX)) {
      storage.removeItem(k);
    }
  }
}
