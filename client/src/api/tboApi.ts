import type {
  AuthSessionResponse,
  AuthUser,
  BlockFeedbackRequest,
  LiveDiscoveryResponse,
  LoginRequest,
  ModelLearningTelemetry,
  OptimizationRequest,
  OptimizationResponse,
  PushHotelToDashboardRequest,
  PushHotelToDashboardResponse,
  SeasonRegime,
  SignUpRequest,
  SupplierIntegrationPayload,
  WashClauseSimRequest,
  WashClauseSimResponse,
} from '../types';
import {
  clearAllCaches,
  coalesceInFlight,
  hashString,
  invalidateNamespaces,
  readCacheEntry,
  stableStringify,
  writeCacheEntry,
  type CacheLookupResult,
} from '../utils/cache';

const API_BASE_URLS = ['/api/v1', 'http://127.0.0.1:8000/api/v1', 'http://localhost:8000/api/v1'];

export const TEMPLATE_CSV_URL = `${API_BASE_URLS[0]}/inventory/template-csv`;

async function apiRequest<T>(
  endpoint: string,
  method: 'GET' | 'POST' = 'POST',
  payload?: unknown,
  signal?: AbortSignal,
  bearerToken?: string
): Promise<T> {
  let lastError: unknown = null;

  const resolvedToken =
    bearerToken ??
    (() => {
      try {
        return typeof window !== 'undefined'
          ? window.localStorage.getItem('tbo-session-token') ?? undefined
          : undefined;
      } catch {
        return undefined;
      }
    })();

  const headers: Record<string, string> = {};
  if (payload !== undefined) headers['Content-Type'] = 'application/json';
  if (resolvedToken) headers['Authorization'] = `Bearer ${resolvedToken}`;

  for (const base of API_BASE_URLS) {
    try {
      const res = await fetch(`${base}/${endpoint}`, {
        method,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        body: payload !== undefined ? JSON.stringify(payload) : undefined,
        signal,
      });

      if (res.ok) {
        return (await res.json()) as T;
      }

      const errBody = await res.json().catch(() => null);
      let detail = `HTTP ${res.status}`;
      if (Array.isArray(errBody?.detail)) {
        detail = errBody.detail
          .map((e: { msg?: string }) => (e?.msg ? String(e.msg) : JSON.stringify(e)))
          .join('; ');
      } else if (errBody?.detail) {
        detail = String(errBody.detail);
      }
      if (res.status >= 400 && res.status < 500) {
        throw new Error(detail);
      }
      lastError = new Error(detail);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      lastError = err;
      if (err instanceof Error && !err.message.includes('Failed to fetch') && !err.message.startsWith('HTTP 5')) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Backend unreachable');
}

export function peekCachedOptimization(
  payload: OptimizationRequest
): CacheLookupResult<OptimizationResponse> {
  return readCacheEntry<OptimizationResponse>('optimization', stableStringify(payload), 'latest');
}

export function optimizeInventory(
  payload: OptimizationRequest,
  signal?: AbortSignal,
  options?: { forceRefresh?: boolean }
): Promise<OptimizationResponse> {
  const reqKey = stableStringify(payload);
  if (!options?.forceRefresh) {
    const cached = readCacheEntry<OptimizationResponse>('optimization', reqKey, 'latest');
    if (cached.status === 'fresh' && cached.data) {
      return Promise.resolve(cached.data);
    }
  }
  return coalesceInFlight(
    `opt:${reqKey}`,
    async (sharedSignal) => {
      const res = await apiRequest<OptimizationResponse>('optimize', 'POST', payload, sharedSignal);
      writeCacheEntry('optimization', reqKey, res, 'latest');
      return res;
    },
    signal
  );
}

export function simulateWashClause(
  payload: WashClauseSimRequest,
  signal?: AbortSignal
): Promise<WashClauseSimResponse> {
  const reqKey = stableStringify(payload);
  const cached = readCacheEntry<WashClauseSimResponse>('wash', reqKey);
  if (cached.status === 'fresh' && cached.data) {
    return Promise.resolve(cached.data);
  }
  return coalesceInFlight(
    `wash:${reqKey}`,
    async (sharedSignal) => {
      const res = await apiRequest<WashClauseSimResponse>(
        'simulate-wash-clause',
        'POST',
        payload,
        sharedSignal
      );
      writeCacheEntry('wash', reqKey, res);
      return res;
    },
    signal
  );
}

/** Intentionally uncached: always builds a fresh supplier PO commitment payload. */
export function fetchSupplierPayload(
  payload: OptimizationRequest
): Promise<SupplierIntegrationPayload> {
  return apiRequest<SupplierIntegrationPayload>('supplier-integration/payload', 'POST', payload);
}

export function uploadInventoryCsv(
  csvContent: string,
  filename: string
): Promise<{ status: string; count: number; dataset_name: string }> {
  return apiRequest<{ status: string; count: number; dataset_name: string }>('inventory/upload-csv', 'POST', {
    csv_content: csvContent,
    filename,
  }).then((res) => {
    invalidateNamespaces(['optimization', 'wash', 'telemetry']);
    return res;
  });
}

export function resetInventory(): Promise<{ count: number; dataset_name: string }> {
  return apiRequest<{ count: number; dataset_name: string }>('inventory/reset', 'POST').then((res) => {
    invalidateNamespaces(['optimization', 'wash', 'telemetry']);
    return res;
  });
}

export function fetchLearningTelemetry(
  signal?: AbortSignal
): Promise<ModelLearningTelemetry> {
  const cached = readCacheEntry<ModelLearningTelemetry>('telemetry', 'global');
  if (cached.status === 'fresh' && cached.data) {
    return Promise.resolve(cached.data);
  }
  return coalesceInFlight(
    'telemetry:global',
    async (sharedSignal) => {
      const res = await apiRequest<ModelLearningTelemetry>('learning-telemetry', 'GET', undefined, sharedSignal);
      writeCacheEntry('telemetry', 'global', res);
      return res;
    },
    signal
  );
}

export function submitBlockFeedback(
  payload: BlockFeedbackRequest
): Promise<ModelLearningTelemetry> {
  return apiRequest<ModelLearningTelemetry>('feedback', 'POST', payload).then((res) => {
    invalidateNamespaces(['optimization', 'wash', 'telemetry']);
    writeCacheEntry('telemetry', 'global', res);
    return res;
  });
}

export function resetBlockFeedback(): Promise<ModelLearningTelemetry> {
  return apiRequest<ModelLearningTelemetry>('feedback/reset', 'POST').then((res) => {
    invalidateNamespaces(['optimization', 'wash', 'telemetry']);
    writeCacheEntry('telemetry', 'global', res);
    return res;
  });
}

export function signupUser(payload: SignUpRequest): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('auth/signup', 'POST', payload).then((res) => {
    clearAllCaches();
    return res;
  });
}

export function loginUser(payload: LoginRequest): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('auth/login', 'POST', payload).then((res) => {
    clearAllCaches();
    return res;
  });
}

export function peekCachedSession(
  token: string
): CacheLookupResult<{ user: AuthUser; expires_at: string }> {
  const cached = readCacheEntry<{ user: AuthUser; expires_at: string }>('auth', hashString(token));
  if (cached.data) {
    const exp = Date.parse(cached.data.expires_at);
    if (Number.isFinite(exp) && exp <= Date.now()) {
      return { status: 'miss' };
    }
  }
  return cached;
}

export function validateSession(
  token: string,
  signal?: AbortSignal,
  options?: { forceRefresh?: boolean }
): Promise<{ user: AuthUser; expires_at: string }> {
  const tokenKey = hashString(token);
  if (!options?.forceRefresh) {
    const cached = peekCachedSession(token);
    if (cached.status === 'fresh' && cached.data) {
      return Promise.resolve(cached.data);
    }
  }
  return coalesceInFlight(
    `auth:${tokenKey}`,
    async (sharedSignal) => {
      const res = await apiRequest<{ user: AuthUser; expires_at: string }>(
        'auth/me',
        'GET',
        undefined,
        sharedSignal,
        token
      );
      writeCacheEntry('auth', tokenKey, res);
      return res;
    },
    signal
  );
}

export function logoutUser(token: string): Promise<{ status: string }> {
  clearAllCaches();
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('tbo-active-step');
      window.sessionStorage.removeItem('tbo-discovery-last-locality');
    }
  } catch {
    // ignore storage errors
  }
  return apiRequest<{ status: string }>('auth/logout', 'POST', undefined, undefined, token);
}

function buildDiscoveryCacheKey(
  locality: string,
  radiusKm?: number,
  season: SeasonRegime = 'AUTO',
  travelWindow?: string,
  daysToDeparture?: number
): string {
  return stableStringify({
    locality: locality.trim().toLowerCase(),
    radiusKm: radiusKm ?? null,
    season,
    travelWindow: travelWindow?.trim() || null,
    daysToDeparture: daysToDeparture && daysToDeparture >= 1 ? daysToDeparture : null,
  });
}

export function peekCachedDiscovery(
  locality: string,
  radiusKm?: number,
  season: SeasonRegime = 'AUTO',
  travelWindow?: string,
  daysToDeparture?: number
): CacheLookupResult<LiveDiscoveryResponse> {
  return readCacheEntry<LiveDiscoveryResponse>(
    'discovery',
    buildDiscoveryCacheKey(locality, radiusKm, season, travelWindow, daysToDeparture)
  );
}

export function discoverLiveHotels(
  locality: string,
  radiusKm?: number,
  season: SeasonRegime = 'AUTO',
  signal?: AbortSignal,
  travelWindow?: string,
  daysToDeparture?: number,
  options?: { forceRefresh?: boolean }
): Promise<LiveDiscoveryResponse> {
  const cacheKey = buildDiscoveryCacheKey(locality, radiusKm, season, travelWindow, daysToDeparture);
  if (!options?.forceRefresh) {
    const cached = readCacheEntry<LiveDiscoveryResponse>('discovery', cacheKey);
    if (cached.status === 'fresh' && cached.data) {
      return Promise.resolve({ ...cached.data, cache_hit: true });
    }
  }

  const qs = new URLSearchParams({
    locality: locality.trim(),
    season,
  });
  if (radiusKm !== undefined) qs.set('radius_km', String(radiusKm));
  if (travelWindow) qs.set('travel_window', travelWindow);
  if (daysToDeparture && daysToDeparture >= 1) qs.set('days_to_departure', String(daysToDeparture));

  return coalesceInFlight(
    `discovery:${cacheKey}`,
    async (sharedSignal) => {
      const res = await apiRequest<LiveDiscoveryResponse>(
        `discovery/hotels?${qs.toString()}`,
        'GET',
        undefined,
        sharedSignal
      );
      if (res.hotels.length > 0) {
        writeCacheEntry('discovery', cacheKey, res);
      }
      return res;
    },
    signal
  );
}

export function pushDiscoveredHotelToDashboard(
  payload: PushHotelToDashboardRequest
): Promise<PushHotelToDashboardResponse> {
  return apiRequest<PushHotelToDashboardResponse>('discovery/push-to-dashboard', 'POST', payload).then(
    (res) => {
      // Invalidate optimization & wash estimates so radar recalculates with the new SKU immediately
      invalidateNamespaces(['optimization', 'wash', 'telemetry']);
      return res;
    }
  );
}
