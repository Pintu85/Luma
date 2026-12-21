import { API_BASE_URL, ApiError, apiRequest } from '@/services/apiClient';

const SESSION_STORAGE_KEY = 'luma:apiSession';

export interface ApiUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export interface ApiSession {
  token: string;
  user: ApiUser;
}

interface AuthResponse {
  token: string;
  user: ApiUser;
}

export async function loginWithApi(email: string, password: string): Promise<ApiSession> {
  return apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  acceptTerms: boolean;
}

export async function registerWithApi(input: RegisterInput): Promise<ApiSession> {
  return apiRequest<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: input,
  });
}

export async function fetchMe(token: string): Promise<ApiUser> {
  return apiRequest<ApiUser>('/api/auth/me', { token });
}

/** Stores the API session in localStorage (remember) or sessionStorage. */
export function saveApiSession(session: ApiSession, remember: boolean): void {
  try {
    clearApiSession();
    const target = remember ? window.localStorage : window.sessionStorage;
    target.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // The session still lives in memory for this tab.
  }
}

export function readApiSession(): ApiSession | null {
  try {
    const raw =
      window.localStorage.getItem(SESSION_STORAGE_KEY) ?? window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ApiSession;
    if (!parsed?.token || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearApiSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export { API_BASE_URL, ApiError };
