import type {
  AuthSessionResponse,
  AuthUser,
  BlockFeedbackRequest,
  LoginRequest,
  ModelLearningTelemetry,
  OptimizationRequest,
  OptimizationResponse,
  SignUpRequest,
  SupplierIntegrationPayload,
  WashClauseSimRequest,
  WashClauseSimResponse,
} from '../types';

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

  const headers: Record<string, string> = {};
  if (payload !== undefined) headers['Content-Type'] = 'application/json';
  if (bearerToken) headers['Authorization'] = `Bearer ${bearerToken}`;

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

export function optimizeInventory(
  payload: OptimizationRequest,
  signal?: AbortSignal
): Promise<OptimizationResponse> {
  return apiRequest<OptimizationResponse>('optimize', 'POST', payload, signal);
}

export function simulateWashClause(
  payload: WashClauseSimRequest,
  signal?: AbortSignal
): Promise<WashClauseSimResponse> {
  return apiRequest<WashClauseSimResponse>('simulate-wash-clause', 'POST', payload, signal);
}

export function fetchSupplierPayload(
  payload: OptimizationRequest
): Promise<SupplierIntegrationPayload> {
  return apiRequest<SupplierIntegrationPayload>('supplier-integration/payload', 'POST', payload);
}

export function uploadInventoryCsv(
  csvContent: string,
  filename: string
): Promise<{ status: string; count: number; dataset_name: string }> {
  return apiRequest('inventory/upload-csv', 'POST', { csv_content: csvContent, filename });
}

export function resetInventory(): Promise<{ count: number; dataset_name: string }> {
  return apiRequest('inventory/reset', 'POST');
}

export function fetchLearningTelemetry(
  signal?: AbortSignal
): Promise<ModelLearningTelemetry> {
  return apiRequest<ModelLearningTelemetry>('learning-telemetry', 'GET', undefined, signal);
}

export function submitBlockFeedback(
  payload: BlockFeedbackRequest
): Promise<ModelLearningTelemetry> {
  return apiRequest<ModelLearningTelemetry>('feedback', 'POST', payload);
}

export function resetBlockFeedback(): Promise<ModelLearningTelemetry> {
  return apiRequest<ModelLearningTelemetry>('feedback/reset', 'POST');
}

export function signupUser(payload: SignUpRequest): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('auth/signup', 'POST', payload);
}

export function loginUser(payload: LoginRequest): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('auth/login', 'POST', payload);
}

export function validateSession(
  token: string,
  signal?: AbortSignal
): Promise<{ user: AuthUser; expires_at: string }> {
  return apiRequest<{ user: AuthUser; expires_at: string }>('auth/me', 'GET', undefined, signal, token);
}

export function logoutUser(token: string): Promise<{ status: string }> {
  return apiRequest<{ status: string }>('auth/logout', 'POST', undefined, undefined, token);
}
