import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export type NotificationCategory = 'social' | 'ai' | 'payments' | 'subscription' | 'integrations' | 'account';
export type NotificationSeverity = 'info' | 'success' | 'warning' | 'error';

export interface ServerNotification {
  id: string;
  category: NotificationCategory;
  eventType: string;
  severity: NotificationSeverity;
  title: string;
  message: string;
  platform: string | null;
  businessId: string | null;
  businessName: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  /** An app path such as /billing (the server never sends external links). */
  link: string | null;
  isRead: boolean;
  createdAtUtc: string;
  readAtUtc: string | null;
}

export interface NotificationPage {
  items: ServerNotification[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface NotificationPreferences {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  socialPublishingEnabled: boolean;
  aiGenerationEnabled: boolean;
  paymentEnabled: boolean;
  subscriptionEnabled: boolean;
  integrationEnabled: boolean;
  /** Whether the server can send email at all. */
  emailConfigured: boolean;
  /** Account and security notifications are always shown. */
  securityAlwaysOn: boolean;
}

export type PreferenceKey = Exclude<keyof NotificationPreferences, 'emailConfigured' | 'securityAlwaysOn'>;

export interface ActivityItem {
  id: string;
  category: NotificationCategory;
  action: string;
  title: string;
  description: string;
  status: 'success' | 'failed' | 'cancelled' | 'scheduled' | 'info' | string | null;
  platform: string | null;
  businessId: string | null;
  businessName: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  link: string | null;
  createdAtUtc: string;
}

export interface ActivityPage {
  items: ActivityItem[];
  nextCursor: string | null;
}

export interface RealtimeTicket {
  ticket: string;
  expiresInSeconds: number;
  hubPath: string;
}

export const NOTIFICATION_CATEGORIES: Array<{ id: NotificationCategory; label: string }> = [
  { id: 'social', label: 'Publishing' },
  { id: 'ai', label: 'AI' },
  { id: 'payments', label: 'Payments' },
  { id: 'subscription', label: 'Subscription' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'account', label: 'Account & security' },
];

export function categoryLabel(category: string): string {
  return NOTIFICATION_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

const token = () => readApiSession()?.token ?? null;

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function fetchNotifications(options: {
  category?: NotificationCategory | null;
  unread?: boolean;
  before?: string | null;
  limit?: number;
} = {}): Promise<NotificationPage> {
  return apiRequest<NotificationPage>(
    `/api/notifications${query({ category: options.category, unread: options.unread, before: options.before, limit: options.limit })}`,
    { token: token() },
  );
}

export const fetchUnreadCount = () =>
  apiRequest<{ count: number }>('/api/notifications/unread-count', { token: token() });

export const markNotificationRead = (id: string) =>
  apiRequest<{ unreadCount: number }>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PUT', token: token() });

export const markAllNotificationsRead = (category?: NotificationCategory | null) =>
  apiRequest<{ updated: number; unreadCount: number }>(`/api/notifications/read-all${query({ category })}`, { method: 'PUT', token: token() });

export const deleteNotification = (id: string) =>
  apiRequest<{ unreadCount: number }>(`/api/notifications/${encodeURIComponent(id)}`, { method: 'DELETE', token: token() });

export const fetchNotificationPreferences = () =>
  apiRequest<NotificationPreferences>('/api/notifications/preferences', { token: token() });

export const updateNotificationPreferences = (changes: Partial<Record<PreferenceKey, boolean>>) =>
  apiRequest<NotificationPreferences>('/api/notifications/preferences', { method: 'PUT', body: changes, token: token() });

export const fetchRealtimeTicket = () =>
  apiRequest<RealtimeTicket>('/api/notifications/realtime-ticket', { method: 'POST', token: token() });

export function fetchActivity(options: { category?: NotificationCategory | null; before?: string | null; limit?: number } = {}): Promise<ActivityPage> {
  return apiRequest<ActivityPage>(`/api/activity${query({ category: options.category, before: options.before, limit: options.limit })}`, {
    token: token(),
  });
}

/** Only app paths are followed; anything else is ignored. */
export function safeAppLink(link: string | null | undefined): string | null {
  if (!link || !link.startsWith('/') || link.startsWith('//') || link.includes('\\')) return null;
  return link;
}

/** Groups items by local day: "Today", "Yesterday" or a date. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((start(now) - start(date)) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

/** Merges a new page into a list, keeping order (newest first) and dropping duplicates by id. */
export function mergeById<T extends { id: string }>(current: T[], incoming: T[], position: 'start' | 'end' = 'end'): T[] {
  const seen = new Set(current.map((item) => item.id));
  const fresh = incoming.filter((item) => !seen.has(item.id));
  return position === 'start' ? [...fresh, ...current] : [...current, ...fresh];
}
