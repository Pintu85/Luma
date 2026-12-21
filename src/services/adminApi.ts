import { apiRequest } from '@/services/apiClient';
import type { ApiSession } from '@/services/authService';

/** The admin panel has its own session, separate from the customer login. Kept per tab, not remembered. */
const ADMIN_SESSION_KEY = 'luma:adminSession';

export function readAdminSession(): ApiSession | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? (JSON.parse(raw) as ApiSession) : null;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
}

export async function adminLogin(email: string, password: string): Promise<ApiSession> {
  const session = await apiRequest<ApiSession>('/api/admin/auth/login', { method: 'POST', body: { email, password } });
  sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
  return session;
}

async function adminRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const session = readAdminSession();
  if (!session) throw new Error('Your admin session has ended. Sign in again.');
  try {
    return await apiRequest<T>(path, { ...options, token: session.token });
  } catch (err) {
    if ((err as { status?: number }).status === 401) {
      clearAdminSession();
      window.location.assign('/admin/login');
    }
    throw err;
  }
}

export interface AdminOverview { users: number; businesses: number; products: number; content: number; aiRequests: number; aiFailures: number }
export interface AdminUser {
  id: string; email: string; fullName: string; phone?: string | null; credits: number; businesses: number;
  isAdmin: boolean; disabled: boolean; createdAtUtc: string; termsAcceptedAtUtc?: string | null;
}

export interface SaveAdminUser {
  fullName?: string; email?: string; phone?: string; password?: string;
  isAdmin?: boolean; disabled?: boolean; creditAdjustment?: number;
}
export interface AdminUsage {
  id: string; userId: string; operation: string; provider: string; model?: string; status: string; createdAtUtc: string; errorMessage?: string;
}

export interface AdminIntegrationField {
  key: string;
  label: string;
  secret: boolean;
  url: boolean;
  hint?: string | null;
  hasValue: boolean;
  preview: string;
  source: 'admin' | 'environment' | 'none';
}

export interface AdminIntegration {
  key: string;
  name: string;
  group: string;
  description?: string;
  configured: boolean;
  detail: string;
  testMode?: boolean | null;
  keyId?: string | null;
  fields: AdminIntegrationField[];
}

export const fetchAdminOverview = () => adminRequest<AdminOverview>('/api/admin/overview');
export const fetchAdminUsers = () => adminRequest<AdminUser[]>('/api/admin/users');
export const fetchAdminUsage = (take = 50) => adminRequest<AdminUsage[]>(`/api/admin/usage?take=${take}`);
export const fetchAdminIntegrations = () => adminRequest<AdminIntegration[]>('/api/admin/integrations');

/** A non-empty value replaces the setting; an empty string removes the admin override. */
export const saveAdminIntegration = (key: string, values: Record<string, string>) =>
  adminRequest<AdminIntegration>(`/api/admin/integrations/${encodeURIComponent(key)}`, { method: 'PUT', body: { values } });

export const createAdminUser = (input: SaveAdminUser) => adminRequest<AdminUser>('/api/admin/users', { method: 'POST', body: input });
export const updateAdminUser = (id: string, input: SaveAdminUser) =>
  adminRequest<AdminUser>(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
