import { ApiError, apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

const token = () => readApiSession()?.token ?? null;

export type MetaAdsFeature = 'meta_ads' | 'meta_ads_ai' | 'meta_ads_manage';
export type MetaAdsRangePreset = 'today' | '7d' | '30d' | '90d' | 'custom';
export type AdAccountStatus = 'connected' | 'token_expired' | 'permission_missing' | 'disconnected' | string;

export interface MetaAdAccount {
  id: string;
  businessId: string;
  businessName: string | null;
  adAccountId: string;
  name: string;
  currency: string;
  timezoneName: string | null;
  accountStatus: number;
  accountStatusLabel: string;
  metaBusinessName: string | null;
  status: AdAccountStatus;
  canRead: boolean;
  canManage: boolean;
  lastError: string | null;
  tokenExpiresAtUtc: string | null;
  lastSyncedAtUtc: string | null;
  connectedAtUtc: string;
}

export interface MetaAdsStatus {
  configured: boolean;
  features: MetaAdsFeature[];
  maxAdAccounts: number;
  connectedAdAccounts: number;
  accounts: MetaAdAccount[];
}

export interface MetaAdsPendingAccount {
  adAccountId: string;
  name: string;
  currency: string;
  timezoneName: string | null;
  accountStatus: number;
  accountStatusLabel: string;
  businessName: string | null;
  alreadyConnected: boolean;
}

export interface MetaAdsPending {
  businessId: string;
  grantedScopes: string[];
  canManage: boolean;
  accounts: MetaAdsPendingAccount[];
}

/** Metrics as Meta returned them. `null` means Meta did not return it (unavailable), which is not zero. */
export interface MetaAdsMetrics {
  spend: number | null;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  leads: number | null;
  purchases: number | null;
  purchaseValue: number | null;
  roas: number | null;
}

export interface MetaAdsDailyPoint {
  date: string;
  spend: number | null;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
}

export interface MetaAdsRange {
  preset: MetaAdsRangePreset;
  since: string;
  until: string;
}

export interface MetaAdsCampaign {
  id: string;
  name: string;
  objective: string | null;
  status: string;
  effectiveStatus: string | null;
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  startTime: string | null;
  stopTime: string | null;
  createdTime: string | null;
  metrics: MetaAdsMetrics | null;
}

export interface MetaAdsOverview {
  account: MetaAdAccount;
  range: MetaAdsRange;
  hasDelivery: boolean;
  totals: MetaAdsMetrics;
  daily: MetaAdsDailyPoint[];
  campaignStatus: Array<{ status: string; count: number }>;
  topCampaigns: MetaAdsCampaign[];
  fetchedAtUtc: string;
  fromCache: boolean;
  stale: boolean;
  warning: string | null;
}

export interface MetaAdsCampaignList {
  currency: string;
  range: MetaAdsRange;
  items: MetaAdsCampaign[];
  truncated: boolean;
  insightsAvailable: boolean;
  warning: string | null;
}

export interface MetaAdsAdSet {
  id: string;
  name: string;
  status: string;
  effectiveStatus: string | null;
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  optimizationGoal: string | null;
  billingEvent: string | null;
  startTime: string | null;
  endTime: string | null;
  targetingSummary: string | null;
}

export interface MetaAdsAd {
  id: string;
  name: string;
  status: string;
  effectiveStatus: string | null;
  adSetId: string | null;
  creativeName: string | null;
}

export interface MetaAdsCampaignDetail {
  currency: string;
  campaign: MetaAdsCampaign;
  adSets: MetaAdsAdSet[];
  ads: MetaAdsAd[];
  daily: MetaAdsDailyPoint[];
}

export interface MetaAdsStatusResult {
  campaignId: string;
  status: string;
  effectiveStatus: string | null;
  confirmed: boolean;
}

export interface MetaAdsOption {
  value: string;
  label: string;
  hint?: string | null;
}

export interface MetaAdsCreateOptions {
  objectives: MetaAdsOption[];
  callsToAction: MetaAdsOption[];
  specialAdCategories: MetaAdsOption[];
  pages: Array<{ id: string; pageId: string; name: string }>;
  instagramAccount: string | null;
  canManage: boolean;
}

export interface MetaAdsCampaignDraft {
  accountId: string;
  campaignName: string;
  objective: string;
  adSetName: string;
  budgetType: 'daily' | 'lifetime';
  budgetAmount: number;
  startTime: string | null;
  endTime: string | null;
  countries: string[];
  ageMin: number;
  ageMax: number;
  gender: 'all' | 'male' | 'female';
  specialAdCategories: string[];
  facebookPageAccountId: string;
  useInstagram: boolean;
  mediaAssetId: string;
  primaryText: string;
  headline: string;
  description: string;
  destinationUrl: string;
  callToAction: string;
  adName: string;
}

export interface MetaAdsCampaignReview {
  accountName: string;
  currency: string;
  campaignName: string;
  objective: string;
  objectiveLabel: string;
  adSetName: string;
  budgetType: 'daily' | 'lifetime';
  budgetAmount: number;
  maxTotalSpend: number | null;
  spendNote: string;
  startTime: string;
  endTime: string | null;
  countries: string[];
  ageMin: number;
  ageMax: number;
  gender: string;
  specialAdCategories: string[];
  placements: string;
  pageName: string;
  instagramAccount: string | null;
  mediaName: string;
  primaryText: string;
  headline: string;
  description: string | null;
  destinationUrl: string;
  callToAction: string;
  adName: string;
  initialStatus: string;
}

export interface MetaAdsCreateResult {
  campaignId: string;
  adSetId: string;
  creativeId: string;
  adId: string;
  status: string;
  review: MetaAdsCampaignReview;
}

export interface MetaAdsAuditItem {
  id: string;
  action: string;
  objectType: string | null;
  objectId: string | null;
  status: 'success' | 'failed' | string;
  detail: string | null;
  errorCode: string | null;
  createdAtUtc: string;
}

export interface MetaAdsSuggestion {
  objective: string;
  objectiveLabel: string;
  objectiveReason: string;
  audience: { countries: string[]; ageMin: number; ageMax: number; gender: string; interests: string[]; summary: string };
  headlines: string[];
  primaryTexts: string[];
  callToAction: string;
  callToActionLabel: string;
  media: Array<{ mediaAssetId: string; name: string; reason: string }>;
  creditsRemaining: number;
  provider: string;
}

export interface MetaAdsExplanation {
  summary: string;
  highlights: string[];
  suggestions: string[];
  metricsUsed: string[];
  creditsRemaining: number;
  provider: string;
}

export interface RangeQuery {
  range: MetaAdsRangePreset;
  from?: string;
  to?: string;
}

function rangeParams(q: RangeQuery): URLSearchParams {
  const params = new URLSearchParams({ range: q.range });
  if (q.range === 'custom') {
    if (q.from) params.set('from', q.from);
    if (q.to) params.set('to', q.to);
  }
  return params;
}

const base = '/api/meta-ads';

export const fetchMetaAdsStatus = (businessId?: string) =>
  apiRequest<MetaAdsStatus>(`${base}/status${businessId ? `?businessId=${encodeURIComponent(businessId)}` : ''}`, { token: token() });

export const startMetaAdsConnect = (businessId: string) =>
  apiRequest<{ url: string; scopes: string[] }>(`${base}/connect?businessId=${encodeURIComponent(businessId)}`, { token: token() });

export const fetchMetaAdsPending = (session: string) =>
  apiRequest<MetaAdsPending>(`${base}/pending?session=${encodeURIComponent(session)}`, { token: token() });

export const connectMetaAdAccounts = (session: string, businessId: string, adAccountIds: string[]) =>
  apiRequest<{ accounts: MetaAdAccount[] }>(`${base}/accounts`, { method: 'POST', body: { session, businessId, adAccountIds }, token: token() });

export const disconnectMetaAdAccount = (id: string) =>
  apiRequest<{ disconnected: boolean }>(`${base}/accounts/${id}`, { method: 'DELETE', token: token() });

export const fetchMetaAdsAudit = (id: string) =>
  apiRequest<{ items: MetaAdsAuditItem[] }>(`${base}/accounts/${id}/audit`, { token: token() });

export function fetchMetaAdsOverview(id: string, q: RangeQuery, refresh = false) {
  const params = rangeParams(q);
  if (refresh) params.set('refresh', 'true');
  return apiRequest<MetaAdsOverview>(`${base}/accounts/${id}/overview?${params}`, { token: token() });
}

export function fetchMetaAdsCampaigns(id: string, q: RangeQuery, search?: string, status?: string) {
  const params = rangeParams(q);
  if (search) params.set('search', search);
  if (status && status !== 'all') params.set('status', status);
  return apiRequest<MetaAdsCampaignList>(`${base}/accounts/${id}/campaigns?${params}`, { token: token() });
}

export const fetchMetaAdsCampaign = (id: string, campaignId: string, q: RangeQuery) =>
  apiRequest<MetaAdsCampaignDetail>(`${base}/accounts/${id}/campaigns/${encodeURIComponent(campaignId)}?${rangeParams(q)}`, { token: token() });

export const setMetaAdsCampaignStatus = (id: string, campaignId: string, status: 'PAUSED' | 'ACTIVE', confirmSpend = false) =>
  apiRequest<MetaAdsStatusResult>(`${base}/accounts/${id}/campaigns/${encodeURIComponent(campaignId)}/status`, {
    method: 'POST',
    body: { status, confirmSpend },
    token: token(),
  });

export const fetchMetaAdsCreateOptions = (id: string) =>
  apiRequest<MetaAdsCreateOptions>(`${base}/accounts/${id}/create-options`, { token: token() });

export const reviewMetaAdsCampaign = (draft: MetaAdsCampaignDraft) =>
  apiRequest<MetaAdsCampaignReview>(`${base}/accounts/${draft.accountId}/campaigns/review`, { method: 'POST', body: draft, token: token() });

export const createMetaAdsCampaign = (draft: MetaAdsCampaignDraft) =>
  apiRequest<MetaAdsCreateResult>(`${base}/accounts/${draft.accountId}/campaigns`, { method: 'POST', body: draft, token: token() });

export const suggestMetaAds = (businessId: string, goal: string, accountId?: string) =>
  apiRequest<MetaAdsSuggestion>(`${base}/assistant/suggest`, { method: 'POST', body: { businessId, goal, accountId: accountId ?? null }, token: token() });

export const explainMetaAds = (accountId: string, q: RangeQuery, campaignId?: string) =>
  apiRequest<MetaAdsExplanation>(`${base}/assistant/explain`, {
    method: 'POST',
    body: { accountId, range: q.range, from: q.from ?? null, to: q.to ?? null, campaignId: campaignId ?? null },
    token: token(),
  });

// ------------------------------------------------------------------ helpers

export const RANGE_OPTIONS: Array<{ id: MetaAdsRangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'custom', label: 'Custom' },
];

export const STATUS_FILTERS = ['all', 'Active', 'Paused', 'In review', 'With issues', 'Archived'] as const;

export const NOT_AVAILABLE = 'Not available';

/** Money in the ad account's own currency. `null` is shown as unavailable, never as 0. */
export function formatAdMoney(value: number | null | undefined, currency: string, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NOT_AVAILABLE;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      notation: compact && Math.abs(value) >= 100_000 ? 'compact' : 'standard',
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NOT_AVAILABLE;
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NOT_AVAILABLE;
  return `${value.toFixed(2)}%`;
}

export function formatRoas(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NOT_AVAILABLE;
  return `${value.toFixed(2)}×`;
}

/** Groups Meta statuses like the server does, for badges. */
export function statusGroup(effective: string | null, status: string): string {
  switch (effective ?? status) {
    case 'ACTIVE': return 'Active';
    case 'PAUSED': case 'CAMPAIGN_PAUSED': case 'ADSET_PAUSED': return 'Paused';
    case 'IN_PROCESS': case 'PENDING_REVIEW': return 'In review';
    case 'WITH_ISSUES': case 'DISAPPROVED': return 'With issues';
    case 'ARCHIVED': return 'Archived';
    case 'DELETED': return 'Deleted';
    default: return 'Other';
  }
}

export function objectiveLabel(value: string | null): string {
  if (!value) return 'Unknown';
  const map: Record<string, string> = {
    OUTCOME_TRAFFIC: 'Traffic',
    OUTCOME_AWARENESS: 'Awareness',
    OUTCOME_ENGAGEMENT: 'Engagement',
    OUTCOME_LEADS: 'Leads',
    OUTCOME_SALES: 'Sales',
    OUTCOME_APP_PROMOTION: 'App promotion',
  };
  return map[value] ?? value.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

/** Explains why an account cannot be used right now, or null when it is fine. */
export function accountProblem(account: MetaAdAccount): string | null {
  if (account.status === 'token_expired') return 'The Meta connection has expired. Reconnect to keep loading reports.';
  if (account.status === 'permission_missing') return account.lastError ?? 'Meta did not grant the ads permission for this account. Reconnect and allow it.';
  if (account.accountStatus !== 1 && account.accountStatus !== 201) return `Meta reports this ad account as: ${account.accountStatusLabel}.`;
  return null;
}

/** Whether an API error asks the user to reconnect Meta Ads. */
export function needsReconnect(error: unknown): boolean {
  return error instanceof ApiError && Boolean(error.data?.reconnect);
}

/** Whether an API error is a plan restriction (upgrade needed). */
export function isPlanRestriction(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && (error.data?.code === 'plan_feature' || error.data?.code === 'plan_limit');
}

const SELECTED_KEY = 'luma.metaAds.selected';

/** Remembers the chosen ad account per business on this device. */
export function rememberAccount(businessId: string, accountId: string): void {
  try {
    const raw = window.localStorage.getItem(SELECTED_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[businessId] = accountId;
    window.localStorage.setItem(SELECTED_KEY, JSON.stringify(map));
  } catch {
    // Storage can be unavailable (private mode); selection then lasts for the page only.
  }
}

export function rememberedAccount(businessId: string): string | null {
  try {
    const raw = window.localStorage.getItem(SELECTED_KEY);
    return raw ? ((JSON.parse(raw) as Record<string, string>)[businessId] ?? null) : null;
  } catch {
    return null;
  }
}

/** Client-side checks that mirror the server's, so the wizard can explain problems before review. */
export function validateBudget(amount: number, type: 'daily' | 'lifetime', start: string | null, end: string | null, currency: string): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter a budget greater than zero.';
  if (amount < 1) return `Enter a budget of at least 1 ${currency}.`;
  const decimals = (amount.toString().split('.')[1] ?? '').length;
  if (decimals > 2) return 'Use at most two decimal places for the budget.';
  if (type === 'lifetime' && !end) return 'A lifetime budget needs an end date.';
  if (end) {
    const s = start ? new Date(start).getTime() : Date.now();
    const e = new Date(end).getTime();
    if (Number.isNaN(e) || e <= s + 3_600_000) return 'The end time must be at least an hour after the start.';
    if (type === 'lifetime' && e < s + 86_400_000) return 'A lifetime budget needs a schedule of at least 24 hours.';
  }
  return null;
}

export function parseCountries(text: string): string[] {
  return Array.from(new Set(text.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c))));
}
