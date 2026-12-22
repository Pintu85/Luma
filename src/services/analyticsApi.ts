import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export type AnalyticsPlatform = 'instagram' | 'facebook';
export type PlatformFilter = 'all' | AnalyticsPlatform;
export type RangePreset = '7d' | '30d' | '90d' | 'custom';

/** ok, partial, permission_missing, no_insights, rate_limited, needs_reconnect or error. */
export type AccountState = 'ok' | 'partial' | 'permission_missing' | 'no_insights' | 'rate_limited' | 'needs_reconnect' | 'error';

export interface AnalyticsRange {
  preset: RangePreset;
  from: string;
  to: string;
  days: number;
}

export interface AnalyticsAccount {
  id: string;
  platform: AnalyticsPlatform;
  businessId: string;
  businessName: string;
  name: string | null;
  pictureUrl: string | null;
  state: AccountState;
  message: string | null;
  needsReconnect: boolean;
  fetchedAtUtc: string | null;
  fromCache: boolean;
  stale: boolean;
  notes: string[];
}

export interface MetricPart {
  platform: AnalyticsPlatform;
  value: number | null;
  note: string | null;
}

export interface AnalyticsKpi {
  key: string;
  label: string;
  /** Null when it can't be stated honestly (missing data, or numbers that mean different things). */
  value: number | null;
  unit: 'count' | 'percent';
  source: 'api' | 'calculated';
  combined: boolean;
  definition: string;
  note: string | null;
  parts: MetricPart[];
}

export interface SeriesPoint {
  date: string;
  value: number;
}

export interface AnalyticsSeries {
  key: string;
  group: string;
  label: string;
  platform: AnalyticsPlatform;
  source: string;
  definition: string;
  snapshotDays: number;
  points: SeriesPoint[];
}

export interface PlatformSummary {
  platform: AnalyticsPlatform;
  accounts: number;
  accountsWithData: number;
  followers: number | null;
  views: number | null;
  engagement: number | null;
  engagementDefinition: string;
  posts: number;
  postsCapped: boolean;
}

export interface AnalyticsContent {
  id: string;
  platform: AnalyticsPlatform;
  accountId: string;
  accountName: string | null;
  businessId: string;
  contentType: 'image' | 'video' | 'reel' | 'carousel' | 'text' | 'link' | 'other';
  caption: string;
  thumbnailUrl: string | null;
  permalink: string | null;
  publishedAtUtc: string | null;
  reach: number | null;
  views: number | null;
  likes: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  engagement: number | null;
  engagementSource: 'api' | 'calculated' | null;
  engagementRate: number | null;
  note: string | null;
}

export interface AnalyticsOverview {
  range: AnalyticsRange;
  platform: PlatformFilter;
  businessId: string | null;
  metaConfigured: boolean;
  accounts: AnalyticsAccount[];
  kpis: AnalyticsKpi[];
  series: AnalyticsSeries[];
  platforms: PlatformSummary[];
  topContent: AnalyticsContent[];
  lowContent: AnalyticsContent[];
  recentContent: AnalyticsContent[];
  definitions: Record<string, string>;
  notes: string[];
  generatedAtUtc: string;
  oldestFetchedAtUtc: string | null;
}

export interface AnalyticsContentPage {
  range: AnalyticsRange;
  items: AnalyticsContent[];
  total: number;
  page: number;
  pageSize: number;
  accounts: AnalyticsAccount[];
  notes: string[];
}

export interface AnalyticsQuery {
  businessId?: string;
  platform: PlatformFilter;
  range: RangePreset;
  from?: string;
  to?: string;
  refresh?: boolean;
}

export interface ContentQuery extends AnalyticsQuery {
  type?: string;
  search?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function analyticsQueryString(query: ContentQuery): string {
  const params = new URLSearchParams();
  if (query.businessId) params.set('businessId', query.businessId);
  params.set('platform', query.platform);
  params.set('range', query.range);
  if (query.range === 'custom') {
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
  }
  if (query.refresh) params.set('refresh', 'true');
  if (query.type && query.type !== 'all') params.set('type', query.type);
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.sort) params.set('sort', query.sort);
  if (query.dir) params.set('dir', query.dir);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  return params.toString();
}

function token(): string {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return session.token;
}

export function getAnalyticsOverview(query: AnalyticsQuery): Promise<AnalyticsOverview> {
  return apiRequest<AnalyticsOverview>(`/api/analytics/overview?${analyticsQueryString(query)}`, { token: token() });
}

export function getAnalyticsContent(query: ContentQuery): Promise<AnalyticsContentPage> {
  return apiRequest<AnalyticsContentPage>(`/api/analytics/content?${analyticsQueryString(query)}`, { token: token() });
}

export const PLATFORM_LABELS: Record<AnalyticsPlatform, string> = { instagram: 'Instagram', facebook: 'Facebook' };

export const CONTENT_TYPE_LABELS: Record<AnalyticsContent['contentType'], string> = {
  image: 'Image',
  video: 'Video',
  reel: 'Reel',
  carousel: 'Carousel',
  text: 'Text',
  link: 'Link',
  other: 'Other',
};

/** Formats a metric value; null becomes an em dash, never 0. */
export function formatMetric(value: number | null | undefined, unit: 'count' | 'percent' = 'count'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (unit === 'percent') return `${value.toFixed(value >= 10 ? 1 : 2)}%`;
  if (Math.abs(value) >= 10000) return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
  return new Intl.NumberFormat('en').format(Math.round(value * 100) / 100);
}

export const STATE_TEXT: Record<AccountState, string> = {
  ok: 'Up to date',
  partial: 'Some metrics missing',
  permission_missing: 'Insights permission missing',
  no_insights: 'No insights from Meta',
  rate_limited: 'Meta rate limit',
  needs_reconnect: 'Reconnect required',
  error: 'Could not load',
};
