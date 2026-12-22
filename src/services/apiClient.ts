export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? 'http://localhost:5066';

export class ApiError extends Error {
  status: number;
  /** The parsed JSON error body, when the server sent one (for fields such as requiresConfirmation). */
  data: Record<string, unknown> | null;

  constructor(message: string, status: number, data: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }

  /** True when the API could not be reached at all (server down, CORS, network). */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string | null;
}

/**
 * Access tokens are short-lived. A refresher swaps an expired one for a new one (using the stored refresh
 * token) and returns it, or null when the token is not one it manages or the session has ended.
 */
type TokenRefresher = (staleToken: string) => Promise<string | null>;
const refreshers: TokenRefresher[] = [];

export function registerTokenRefresher(refresher: TokenRefresher): void {
  refreshers.push(refresher);
}

export async function refreshToken(staleToken: string): Promise<string | null> {
  for (const refresher of refreshers) {
    const next = await refresher(staleToken);
    if (next) return next;
  }
  return null;
}

async function send(path: string, method: string, body: unknown, token: string | null | undefined): Promise<Response> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('The Luma server is not reachable. Check that the API is running.', 0);
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token } = options;
  let response = await send(path, method, body, token);
  // An expired access token: refresh once and retry. Sign-in endpoints never retry.
  if (response.status === 401 && token && !path.startsWith('/api/auth/') && !path.startsWith('/api/admin/auth/')) {
    const fresh = await refreshToken(token);
    if (fresh) response = await send(path, method, body, fresh);
  }

  if (response.status === 204) return undefined as T;

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const serverMessage =
      payload && typeof payload === 'object' && 'message' in payload
        ? String((payload as { message: unknown }).message)
        : '';
    const fallback =
      response.status === 401
        ? 'Your session has ended. Sign in again.'
        : `The server returned an error (${response.status}).`;
    const data = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
    throw new ApiError(serverMessage || fallback, response.status, data);
  }

  return payload as T;
}
