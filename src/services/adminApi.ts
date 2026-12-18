import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface AdminOverview {
  users: number;
  businesses: number;
  products: number;
  content: number;
  aiRequests: number;
  aiFailures: number;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  credits: number;
  businesses: number;
  isAdmin: boolean;
}

export interface AdminUsage {
  id: string;
  userId: string;
  operation: string;
  provider: string;
  model?: string;
  status: string;
  createdAtUtc: string;
  errorMessage?: string;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<AdminOverview>('/api/admin/overview', { token: session.token });
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<AdminUser[]>('/api/admin/users', { token: session.token });
}

export async function fetchAdminUsage(take = 50): Promise<AdminUsage[]> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<AdminUsage[]>(`/api/admin/usage?take=${take}`, { token: session.token });
}

export interface AdminIntegration {
  key: string;
  name: string;
  group: string;
  configured: boolean;
  detail: string;
  testMode?: boolean;
  keyId?: string | null;
}

export async function fetchAdminIntegrations(): Promise<AdminIntegration[]> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<AdminIntegration[]>('/api/admin/integrations', { token: session.token });
}
