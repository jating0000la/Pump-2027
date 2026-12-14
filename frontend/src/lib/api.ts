const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '');
let csrfToken = '';
export function setCsrfToken(token: string) {
  csrfToken = token;
}

type ApiErrorPayload = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, payload: ApiErrorPayload | null) {
    super(payload?.error?.message ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = payload?.error?.code ?? 'REQUEST_FAILED';
    this.details = payload?.error?.details;
  }
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

/**
 * Small typed fetch wrapper. All API responses are JSON (or 204 empty).
 * Errors are normalized into ApiError so UI code can rely on one shape.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = new Headers(init.headers);

  headers.set('Accept', 'application/json');
  headers.set('X-Pump-Request', '1');
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
  if (typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...init,
    credentials: 'same-origin',
    headers,
  });

  if (!response.ok) {
    let payload: ApiErrorPayload | null = null;

    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = null;
    }

    if (response.status === 401 && !normalizedPath.startsWith('/auth/login'))
      window.dispatchEvent(new Event('session-expired'));
    throw new ApiError(response.status, payload);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
