import { API_BASE_URL, ApiError, apiRequest, registerTokenRefresher } from '@/services/apiClient';

const SESSION_STORAGE_KEY = 'luma:apiSession';

export interface ApiUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

/** A signed-in session. The access token lasts minutes; the refresh token renews it and rotates each time. */
export interface ApiSession {
  token: string;
  refreshToken?: string;
  user: ApiUser;
}

interface AuthResponse {
  token: string;
  refreshToken?: string;
  expiresAtUtc?: string;
  user: ApiUser;
}

export interface RegisterPending {
  verificationRequired: true;
  email: string;
  emailSent: boolean;
  message: string;
}

export async function loginWithApi(email: string, password: string, remember = true): Promise<ApiSession> {
  const res = await apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: { email, password, remember },
  });
  return { token: res.token, refreshToken: res.refreshToken, user: res.user };
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  confirmPassword?: string;
  phone?: string;
  acceptTerms: boolean;
}

/** Returns a session when the server signs the user straight in, or a pending result when the email must be verified first. */
export async function registerWithApi(input: RegisterInput): Promise<ApiSession | RegisterPending> {
  const res = await apiRequest<AuthResponse | RegisterPending>('/api/auth/register', {
    method: 'POST',
    body: input,
  });
  if ('verificationRequired' in res && res.verificationRequired) return res;
  const session = res as AuthResponse;
  return { token: session.token, refreshToken: session.refreshToken, user: session.user };
}

export async function fetchMe(token: string): Promise<ApiUser> {
  return apiRequest<ApiUser>('/api/auth/me', { token });
}

export const verifyEmail = (token: string) =>
  apiRequest<{ verified: boolean; emailChanged: boolean; email: string; message: string }>('/api/auth/verify-email', { method: 'POST', body: { token } });

export const resendVerification = (email: string) =>
  apiRequest<{ message: string }>('/api/auth/resend-verification', { method: 'POST', body: { email } });

export const requestPasswordReset = (email: string) =>
  apiRequest<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email } });

export const checkResetToken = (token: string) =>
  apiRequest<{ valid: boolean }>('/api/auth/reset-password/check', { method: 'POST', body: { token } });

export const resetPassword = (token: string, password: string, confirmPassword: string) =>
  apiRequest<{ message: string }>('/api/auth/reset-password', { method: 'POST', body: { token, password, confirmPassword } });

/** Ends this device's session on the server. Best effort: the browser forgets the session either way. */
export async function logoutWithApi(session: ApiSession | null): Promise<void> {
  if (!session) return;
  try {
    await apiRequest('/api/auth/logout', { method: 'POST', token: session.token, body: { refreshToken: session.refreshToken ?? null } });
  } catch {
    // Already signed out, or the server is unreachable: the session expires on its own.
  }
}

function remembered(): boolean {
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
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

// ------------------------------------------------------------------ refresh

const sessionEndedListeners = new Set<() => void>();

/** Called when the server says the session is over (signed out elsewhere, password changed, account disabled). */
export function onSessionEnded(listener: () => void): () => void {
  sessionEndedListeners.add(listener);
  return () => sessionEndedListeners.delete(listener);
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

let inflight: Promise<string | null> | null = null;

async function rotate(session: ApiSession): Promise<string | null> {
  try {
    const res = await apiRequest<AuthResponse>('/api/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } });
    saveApiSession({ token: res.token, refreshToken: res.refreshToken, user: { ...session.user, ...res.user, role: session.user.role } }, remembered());
    return res.token;
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      // Another tab refreshed first and saved the newer token.
      await wait(400);
      const latest = readApiSession();
      return latest && latest.token !== session.token ? latest.token : null;
    }
    if (error instanceof ApiError && error.status === 401) {
      clearApiSession();
      sessionEndedListeners.forEach((listener) => listener());
    }
    return null;
  }
}

/** Renews the customer session's access token. One refresh at a time, shared by every waiting request. */
export async function refreshApiSession(staleToken?: string): Promise<string | null> {
  const session = readApiSession();
  if (!session?.refreshToken) return null;
  if (staleToken && session.token !== staleToken) return session.token; // already renewed
  if (!inflight) inflight = rotate(session).finally(() => { inflight = null; });
  return inflight;
}

/** The session id inside an access token (not verified here; the server checks every token). */
export function sessionIdOf(token: string): string | null {
  try {
    const payload = token.split('.')[1];
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
    const sid = json.sid ?? json['http://schemas.microsoft.com/ws/2008/06/identity/claims/sid'];
    return typeof sid === 'string' ? sid : null;
  } catch {
    return null;
  }
}

registerTokenRefresher(async (stale) => {
  const session = readApiSession();
  if (!session) return null;
  // Only tokens of this session: the current one, or an older one it already replaced (maybe in another tab).
  const sid = sessionIdOf(stale);
  if (session.token !== stale && (!sid || sid !== sessionIdOf(session.token))) return null;
  return refreshApiSession(stale);
});

export { API_BASE_URL, ApiError };
