import { apiRequest } from '@/services/apiClient';
import type { ApiSession } from '@/services/authService';
import type { FeatureLabel, Plan } from '@/services/subscriptionApi';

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

// ------------------------------------------------------------------ billing


export interface AdminBillingOverview {
  paymentsConfigured: boolean;
  webhookConfigured: boolean;
  testMode: boolean;
  currency: string;
  totalPayingUsers: number;
  activeSubscriptions: number;
  cancellingSubscriptions: number;
  freeUsers: number;
  expiredSubscriptions: number;
  failedPayments: number;
  revenue: { currency: string; amount: number; payments: number }[];
}

export interface AdminPlanInput {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  sortOrder: number;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  monthlyCredits: number;
  maxBusinesses: number;
  maxSocialAccounts: number;
  features: string[];
  highlights: string[];
}

export interface AdminPackage {
  id: string;
  code: string;
  name: string;
  credits: number;
  amount: number;
  currency: string;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminPackageInput {
  code: string;
  name: string;
  credits: number;
  amount: number;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminSubscriptionRow {
  id: string;
  userId: string;
  email: string | null;
  fullName: string;
  planCode: string;
  planName: string;
  billingCycle: string;
  status: string;
  providerStatus: string | null;
  providerSubscriptionId: string | null;
  amount: number;
  currency: string;
  changeKind: string;
  activatedAt: string | null;
  currentPeriodEnd: string | null;
  nextBillingAt: string | null;
  cancelAtPeriodEnd: boolean;
  failureReason: string | null;
  createdAt: string;
}

export interface AdminUserBilling {
  user: { id: string; email: string | null; fullName: string };
  subscriptions: { id: string; plan: string; billingCycle: string; status: string; providerStatus: string | null; changeKind: string; amount: number; currency: string; activatedAtUtc: string | null; currentPeriodEndUtc: string | null; paidThroughUtc: string | null; cancelAtPeriodEnd: boolean; endedAtUtc: string | null; failureReason: string | null; createdAtUtc: string }[];
  payments: { id: string; kind: string; description: string; planId: string; amount: number; amountRefunded: number; currency: string; status: string; credits: number; providerOrderId: string; providerPaymentId: string | null; failureReason: string | null; createdAtUtc: string; paidAtUtc: string | null }[];
  history: { id: number; event: string; fromPlanCode: string | null; toPlanCode: string | null; status: string | null; detail: string | null; actor: string; createdAtUtc: string }[];
  credits: { id: number; delta: number; balanceAfter: number; reason: string; reference: string | null; createdAtUtc: string }[];
}

export const fetchBillingOverview = () => adminRequest<AdminBillingOverview>('/api/admin/billing/overview');
export const fetchBillingPlans = () =>
  adminRequest<{ currency: string; features: FeatureLabel[]; plans: { plan: Plan; subscribers: number }[] }>('/api/admin/billing/plans');
export const createBillingPlan = (input: AdminPlanInput) => adminRequest<Plan>('/api/admin/billing/plans', { method: 'POST', body: input });
export const updateBillingPlan = (id: string, input: AdminPlanInput) =>
  adminRequest<Plan>(`/api/admin/billing/plans/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
export const fetchBillingPackages = () =>
  adminRequest<{ currency: string; packages: { key: string; package: AdminPackage }[] }>('/api/admin/billing/packages');
export const createBillingPackage = (input: AdminPackageInput) =>
  adminRequest<{ key: string; package: AdminPackage }>('/api/admin/billing/packages', { method: 'POST', body: input });
export const updateBillingPackage = (key: string, input: AdminPackageInput) =>
  adminRequest<{ key: string; package: AdminPackage }>(`/api/admin/billing/packages/${encodeURIComponent(key)}`, { method: 'PUT', body: input });
export const fetchBillingSubscriptions = (params: { search?: string; status?: string; page?: number }) => {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.status) query.set('status', params.status);
  query.set('page', String(params.page ?? 1));
  return adminRequest<{ page: number; pageSize: number; total: number; items: AdminSubscriptionRow[] }>(`/api/admin/billing/subscriptions?${query}`);
};
export const fetchUserBilling = (userId: string) => adminRequest<AdminUserBilling>(`/api/admin/billing/users/${encodeURIComponent(userId)}`);
export const syncBillingSubscription = (id: string) =>
  adminRequest<{ id: string; status: string; providerStatus: string | null }>(`/api/admin/billing/subscriptions/${encodeURIComponent(id)}/sync`, { method: 'POST' });
