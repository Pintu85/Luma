import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface Account {
  id: string;
  fullName: string;
  email: string;
  pendingEmail: string | null;
  phone: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  status: 'active' | 'unverified' | 'disabled';
  createdAtUtc: string;
  lastLoginAtUtc: string | null;
  businesses: number;
}

export interface AccountSession {
  id: string;
  createdAtUtc: string;
  lastUsedAtUtc: string;
  expiresAtUtc: string;
  userAgent: string | null;
  ipAddress: string | null;
  current: boolean;
}

export interface AccountActivity {
  id: number;
  event: string;
  actor: 'you' | 'admin' | 'system';
  createdAtUtc: string;
}

function token(): string {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return session.token;
}

export const getAccount = () => apiRequest<Account>('/api/account', { token: token() });

export const updateProfile = (input: { fullName?: string; phone?: string; avatarUrl?: string }) =>
  apiRequest<Account>('/api/account/profile', { method: 'PUT', token: token(), body: input });

export const requestEmailChange = (newEmail: string, currentPassword: string) =>
  apiRequest<{ message: string }>('/api/account/email', { method: 'POST', token: token(), body: { newEmail, currentPassword } });

export const changePassword = (currentPassword: string, newPassword: string, confirmPassword: string) =>
  apiRequest<{ message: string; signedOut: number }>('/api/account/password', { method: 'POST', token: token(), body: { currentPassword, newPassword, confirmPassword } });

export const getSessions = () => apiRequest<AccountSession[]>('/api/account/sessions', { token: token() });

export const revokeSession = (id: string) => apiRequest<void>(`/api/account/sessions/${encodeURIComponent(id)}`, { method: 'DELETE', token: token() });

export const logoutEverywhere = () => apiRequest<{ revoked: number }>('/api/auth/logout-all', { method: 'POST', token: token() });

export const getActivity = () => apiRequest<AccountActivity[]>('/api/account/activity', { token: token() });

export const deleteAccount = (password: string, confirm: string) =>
  apiRequest<{ deleted: boolean; message: string }>('/api/account', { method: 'DELETE', token: token(), body: { password, confirm } });

const EVENT_LABELS: Record<string, string> = {
  registered: 'Account created',
  signed_in: 'Signed in',
  email_verified: 'Email verified',
  email_verified_by_admin: 'Email verified by support',
  email_change_requested: 'Email change requested',
  email_changed: 'Email changed',
  password_changed: 'Password changed',
  password_reset_requested: 'Password reset requested',
  password_reset: 'Password reset',
  password_set_by_admin: 'Password set by support',
  profile_updated: 'Profile updated',
  session_revoked: 'A device was signed out',
  signed_out_everywhere: 'Signed out everywhere',
  sessions_revoked_by_admin: 'Signed out by support',
  account_disabled: 'Account disabled',
  account_enabled: 'Account re-enabled',
  account_deleted: 'Account deleted',
  admin_signed_in: 'Admin panel sign-in',
};

export const activityLabel = (event: string) => EVENT_LABELS[event] ?? event.replace(/_/g, ' ');

/** A short device description from a browser user-agent string. */
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Chrome\//.test(userAgent) ? 'Chrome' : /Firefox\//.test(userAgent) ? 'Firefox' : /Safari\//.test(userAgent) ? 'Safari' : 'Browser';
  const os = /Windows/.test(userAgent) ? 'Windows' : /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : /Mac OS X/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value.endsWith('Z') || value.includes('+') ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
