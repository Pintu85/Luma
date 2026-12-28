import { ApiError, apiRequest, registerTokenRefresher } from '@/services/apiClient';
import { sessionIdOf } from '@/services/authService';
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

/** Signs the admin out on the server too (best effort), then forgets the session. */
export async function adminLogout(): Promise<void> {
  const session = readAdminSession();
  clearAdminSession();
  if (!session) return;
  try {
    await apiRequest('/api/auth/logout', { method: 'POST', token: session.token, body: { refreshToken: session.refreshToken ?? null } });
  } catch {
    // The session expires on its own.
  }
}

let adminInflight: Promise<string | null> | null = null;

async function rotateAdmin(session: ApiSession): Promise<string | null> {
  try {
    const res = await apiRequest<ApiSession>('/api/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } });
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ token: res.token, refreshToken: res.refreshToken, user: session.user }));
    return res.token;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) clearAdminSession();
    return null;
  }
}

registerTokenRefresher(async (stale) => {
  const session = readAdminSession();
  if (!session?.refreshToken) return null;
  const sid = sessionIdOf(stale);
  if (session.token !== stale && (!sid || sid !== sessionIdOf(session.token))) return null;
  if (session.token !== stale) return session.token;
  if (!adminInflight) adminInflight = rotateAdmin(session).finally(() => { adminInflight = null; });
  return adminInflight;
});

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
  isAdmin: boolean; disabled: boolean; emailVerified?: boolean; createdAtUtc: string; termsAcceptedAtUtc?: string | null;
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

/** Today's Cloudflare Workers AI image use, as Luma estimates it from its own records. */
export interface AdminImageUsage {
  provider: string;
  model: string;
  configured: boolean;
  imagesToday: number;
  estimatedNeurons: number;
  budget: number;
  freeDailyNeurons: number;
  neuronsPerImage: number;
  imagesLeft: number;
  warnAtPercent: number;
  resetsAtUtc: string;
}

export const fetchAdminImageUsage = () => adminRequest<AdminImageUsage>('/api/admin/image-generation/usage');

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
  /** Meta ad accounts a user may connect. */
  maxAdAccounts: number;
  /** Media Library storage in MB; 0 means no limit. */
  storageLimitMb: number;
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

// ------------------------------------------------------------------ accounts

export type AccountStatus = 'active' | 'unverified' | 'disabled' | 'deleted';

export interface AdminAccountRow {
  id: string;
  fullName: string;
  email: string | null;
  status: AccountStatus;
  emailVerified: boolean;
  isAdmin: boolean;
  createdAtUtc: string;
  lastLoginAtUtc: string | null;
  businesses: number;
  credits: number;
  plan: string;
  planStatus: string;
}

export interface AdminAccountDetail {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  status: AccountStatus;
  emailVerified: boolean;
  isAdmin: boolean;
  createdAtUtc: string;
  lastLoginAtUtc: string | null;
  disabledAtUtc: string | null;
  deletedAtUtc: string | null;
  termsAcceptedAtUtc: string | null;
  credits: number;
  activeSessions: number;
  subscription: { plan: string; status: string; billingCycle: string | null; accessEndsAtUtc: string | null; cancelAtPeriodEnd: boolean };
  businesses: { id: string; name: string; category: string; website: string; contactEmail: string; contactPhone: string; location: string; createdAtUtc: string }[];
  activity: { id: number; event: string; detail: string | null; actor: string; ipAddress: string | null; createdAtUtc: string }[];
}

export const fetchAdminAccounts = (params: { search?: string; status?: string; page?: number }) => {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.status) query.set('status', params.status);
  query.set('page', String(params.page ?? 1));
  return adminRequest<{ page: number; pageSize: number; total: number; items: AdminAccountRow[] }>(`/api/admin/accounts?${query}`);
};
export const fetchAdminAccount = (id: string) => adminRequest<AdminAccountDetail>(`/api/admin/accounts/${encodeURIComponent(id)}`);
export const disableAdminAccount = (id: string) => adminRequest<{ status: string }>(`/api/admin/accounts/${encodeURIComponent(id)}/disable`, { method: 'POST' });
export const enableAdminAccount = (id: string) => adminRequest<{ status: string }>(`/api/admin/accounts/${encodeURIComponent(id)}/enable`, { method: 'POST' });
export const verifyAdminAccountEmail = (id: string) => adminRequest<{ emailVerified: boolean }>(`/api/admin/accounts/${encodeURIComponent(id)}/verify-email`, { method: 'POST' });
export const revokeAdminAccountSessions = (id: string) => adminRequest<{ signedOut: number }>(`/api/admin/accounts/${encodeURIComponent(id)}/revoke-sessions`, { method: 'POST' });

// ------------------------------------------------------------------ media storage

export interface AdminMediaOverview {
  totalBytes: number;
  totalFiles: number;
  imageBytes: number;
  videoBytes: number;
  usersWithMedia: number;
  largeFiles: number;
  bySource: { source: string; bytes: number; files: number }[];
  storage: { mode: 'r2' | 'local' | 'none'; available: boolean; privateBucketProblem: string | null; publicBucketProblem: string | null };
  limits: { maxImageMb: number; maxVideoMb: number; largeFileMb: number; signedUrlMinutes: number };
  plans: { code: string; name: string; isActive: boolean; storageLimitMb: number }[];
}

export interface AdminMediaUserRow {
  userId: string;
  fullName: string;
  email: string | null;
  usedBytes: number;
  files: number;
  videos: number;
  lastUploadAtUtc: string;
}

export interface AdminMediaFile {
  id: string;
  fileName: string;
  kind: string;
  source: string;
  contentType: string;
  sizeBytes: number;
  createdAtUtc: string;
}

export interface AdminLargeFile extends AdminMediaFile {
  userId: string;
  email: string | null;
  fullName: string;
}

export const fetchAdminMediaOverview = () => adminRequest<AdminMediaOverview>('/api/admin/media/overview');

export function fetchAdminMediaUsers(search: string, page: number) {
  const params = new URLSearchParams({ page: String(page) });
  if (search) params.set('search', search);
  return adminRequest<{ page: number; pageSize: number; total: number; items: AdminMediaUserRow[] }>(`/api/admin/media/users?${params.toString()}`);
}

export const fetchAdminMediaUserFiles = (userId: string) =>
  adminRequest<{ user: { id: string; fullName: string; email: string | null }; total: number; items: AdminMediaFile[] }>(`/api/admin/media/users/${encodeURIComponent(userId)}`);

export const fetchAdminLargeMedia = (minMb?: number) =>
  adminRequest<AdminLargeFile[]>(`/api/admin/media/large${minMb ? `?minMb=${minMb}` : ''}`);

// ---------------------------------------------------------------- Social analytics health

export interface AdminAnalyticsAccount {
  platform: 'instagram' | 'facebook';
  businessName: string;
  ownerEmail: string;
  connectionStatus: 'connected' | 'needs_reconnect' | 'disconnected';
  lastSuccessAtUtc: string | null;
  lastErrorCode: string | null;
  lastErrorAtUtc: string | null;
  consecutiveFailures: number;
  totalFailures: number;
}

export interface AdminAnalyticsHealth {
  instagramConnected: number;
  instagramNeedsReconnect: number;
  facebookConnected: number;
  facebookNeedsReconnect: number;
  lastSuccessAtUtc: string | null;
  accountsFailing: number;
  totalFailures: number;
  errors: Array<{ code: string; accounts: number }>;
  accounts: AdminAnalyticsAccount[];
}

/** Connection and sync health only: no metric values, captions or tokens. */
export function fetchAdminAnalyticsHealth(): Promise<AdminAnalyticsHealth> {
  return adminRequest<AdminAnalyticsHealth>('/api/admin/analytics/health');
}

// ------------------------------------------------------------------ licensed music library

export interface MusicTrackAdmin {
  id: string;
  title: string;
  artist: string;
  mood: string;
  durationSeconds: number | null;
  sizeBytes: number;
  contentType: string;
  licenseName: string;
  licenseUrl: string;
  sourceUrl: string;
  attribution: string;
  allowsCommercialUse: boolean;
  isActive: boolean;
  createdAtUtc: string;
}

export interface MusicLibraryAdmin {
  tracks: MusicTrackAdmin[];
  storageAvailable: boolean;
  maxMb: number;
}

export interface NewMusicTrackInput {
  title: string;
  artist: string;
  mood: string;
  licenseName: string;
  licenseUrl: string;
  sourceUrl: string;
  attribution: string;
  allowsCommercialUse: boolean;
}

export const fetchMusicTracks = () => adminRequest<MusicLibraryAdmin>('/api/admin/music');

/** Adds a track. The licence fields are required by the server; the file is checked by its bytes. */
export function uploadMusicTrack(file: File, input: NewMusicTrackInput): Promise<MusicTrackAdmin> {
  const form = new FormData();
  form.append('file', file, file.name);
  for (const [key, value] of Object.entries(input)) form.append(key, String(value));
  return adminRequest<MusicTrackAdmin>('/api/admin/music', { method: 'POST', body: form });
}

export const updateMusicTrack = (id: string, changes: Partial<Omit<MusicTrackAdmin, 'id' | 'sizeBytes' | 'contentType' | 'durationSeconds' | 'createdAtUtc'>>) =>
  adminRequest<MusicTrackAdmin>(`/api/admin/music/${encodeURIComponent(id)}`, { method: 'PUT', body: changes });

export const deleteMusicTrack = (id: string) => adminRequest<void>(`/api/admin/music/${encodeURIComponent(id)}`, { method: 'DELETE' });
