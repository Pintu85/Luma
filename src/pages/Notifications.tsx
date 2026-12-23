import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, BellOff, CheckCheck, ExternalLink, History, Settings2, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { categoryVisual, platformLabel, SEVERITY_DOT } from '@/components/notifications/notificationVisuals';
import { cn, relativeTime } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useNotificationStore } from '@/store/useNotificationStore';
import {
  categoryLabel,
  dayLabel,
  fetchNotifications,
  mergeById,
  NOTIFICATION_CATEGORIES,
  safeAppLink,
  type NotificationCategory,
  type ServerNotification,
} from '@/services/notificationsApi';

const PAGE_SIZE = 20;

export function Notifications() {
  const navigate = useNavigate();
  const authMode = useAppStore((s) => s.authMode);
  const toast = useAppStore((s) => s.toast);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const version = useNotificationStore((s) => s.version);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const remove = useNotificationStore((s) => s.remove);

  const [category, setCategory] = useState<NotificationCategory | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<ServerNotification[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const filterKey = useRef(0);

  const load = useCallback(async () => {
    const key = ++filterKey.current;
    setLoading(true);
    setError(null);
    try {
      const page = await fetchNotifications({ category, unread: unreadOnly, limit: PAGE_SIZE });
      if (key !== filterKey.current) return;
      setItems(page.items);
      setCursor(page.nextCursor);
    } catch (e) {
      if (key === filterKey.current) setError(e instanceof Error ? e.message : 'Notifications could not be loaded.');
    } finally {
      if (key === filterKey.current) setLoading(false);
    }
  }, [category, unreadOnly]);

  useEffect(() => {
    if (authMode === 'api') void load();
  }, [authMode, load]);

  // A live notification arrived (or another tab changed something): pick up the newest items.
  useEffect(() => {
    if (authMode !== 'api' || version === 0) return;
    let cancelled = false;
    fetchNotifications({ category, unread: unreadOnly, limit: PAGE_SIZE })
      .then((page) => {
        if (cancelled) return;
        setItems((current) => {
          const fresh = new Map(page.items.map((n) => [n.id, n]));
          const updated = current.map((n) => fresh.get(n.id) ?? n);
          return mergeById(updated, page.items, 'start');
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchNotifications({ category, unread: unreadOnly, limit: PAGE_SIZE, before: cursor });
      setItems((current) => mergeById(current, page.items));
      setCursor(page.nextCursor);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Older notifications could not be loaded.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const open = (n: ServerNotification) => {
    if (!n.isRead) {
      void markRead(n.id);
      setItems((current) => current.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    }
    const link = safeAppLink(n.link);
    if (link) navigate(link);
  };

  const onMarkRead = async (n: ServerNotification) => {
    setItems((current) => current.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    await markRead(n.id);
  };

  const onDelete = async (n: ServerNotification) => {
    setBusyId(n.id);
    try {
      await remove(n.id);
      setItems((current) => current.filter((x) => x.id !== n.id));
      toast('Notification deleted.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'The notification could not be deleted.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const onMarkAll = async () => {
    await markAllRead(category);
    setItems((current) => current.map((n) => ({ ...n, isRead: true })));
    toast(category ? `All ${categoryLabel(category)} notifications marked as read.` : 'All notifications marked as read.', 'success');
  };

  if (authMode !== 'api') {
    return (
      <div>
        <PageHeader title="Notifications" icon={Bell} description="Sign in with the Luma server to see your account notifications." />
        <section className="card">
          <EmptyState icon={BellOff} title="Not available in the local demo" description="Notifications come from real events in your Luma account, such as posts, payments and connections." />
        </section>
      </div>
    );
  }

  // Group by day for the timeline.
  const groups: Array<{ label: string; items: ServerNotification[] }> = [];
  for (const n of items) {
    const label = dayLabel(n.createdAtUtc);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(n);
    else groups.push({ label, items: [n] });
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        icon={Bell}
        eyebrow="Notification center"
        description="Events in your account that need your attention: publishing results, AI jobs, payments, connections and security."
        actions={
          <>
            <Link to="/activity" className="btn btn-secondary">
              <History className="h-4 w-4" /> Activity
            </Link>
            <Link to="/settings?tab=notifications" className="btn btn-secondary">
              <Settings2 className="h-4 w-4" /> Settings
            </Link>
            <Button onClick={() => void onMarkAll()} disabled={unreadCount === 0}>
              <CheckCheck className="h-4 w-4" /> Mark all as read
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter notifications">
        <FilterChip active={category === null} onClick={() => setCategory(null)}>All</FilterChip>
        {NOTIFICATION_CATEGORIES.map((c) => (
          <FilterChip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
            {c.label}
          </FilterChip>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
        <FilterChip active={unreadOnly} onClick={() => setUnreadOnly((v) => !v)}>
          Unread only{unreadCount > 0 ? ` (${unreadCount})` : ''}
        </FilterChip>
      </div>

      <section className="card overflow-hidden">
        {loading ? (
          <div className="divide-y divide-line" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 p-4">
                <div className="h-10 w-10 animate-pulse rounded-xl bg-ink/[0.06]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 animate-pulse rounded bg-ink/[0.06]" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-ink/[0.04]" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={AlertTriangle}
            title="Notifications could not be loaded"
            description={error}
            action={<Button variant="secondary" onClick={() => void load()}>Try again</Button>}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title={unreadOnly || category ? 'Nothing here' : 'No notifications yet'}
            description={
              unreadOnly || category
                ? 'No notifications match these filters.'
                : 'When a post is published, a payment goes through or a connection needs attention, it shows up here.'
            }
          />
        ) : (
          <div>
            {groups.map((group) => (
              <div key={group.label}>
                <div className="sticky top-0 z-[1] border-b border-line bg-surface/95 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted backdrop-blur">
                  {group.label}
                </div>
                <ul className="divide-y divide-line">
                  {group.items.map((n) => {
                    const visual = categoryVisual(n.category);
                    const Icon = visual.icon;
                    const link = safeAppLink(n.link);
                    return (
                      <li key={n.id} className={cn('group flex gap-3 p-4 transition hover:bg-ink/[0.02]', !n.isRead && 'bg-brand-500/[0.035]')}>
                        <span className={cn('mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', visual.className)}>
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <button type="button" onClick={() => open(n)} className="block w-full text-left">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className={cn('h-2 w-2 shrink-0 rounded-full', SEVERITY_DOT[n.severity] ?? SEVERITY_DOT.info)} aria-hidden="true" />
                              <span className={cn('text-sm text-ink', n.isRead ? 'font-semibold' : 'font-bold')}>{n.title}</span>
                              {!n.isRead && <span className="rounded-full bg-brand-500/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700 dark:text-brand-300">New</span>}
                            </span>
                            <span className="mt-1 block text-sm leading-relaxed text-muted">{n.message}</span>
                          </button>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-muted">
                            <span title={new Date(n.createdAtUtc).toLocaleString()}>{relativeTime(n.createdAtUtc)}</span>
                            <span>{categoryLabel(n.category)}</span>
                            {platformLabel(n.platform) && <span>{platformLabel(n.platform)}</span>}
                            {n.businessName && <span>{n.businessName}</span>}
                            {link && (
                              <button type="button" onClick={() => open(n)} className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-300">
                                Open <ExternalLink className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-start gap-1 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                          {!n.isRead && (
                            <button type="button" onClick={() => void onMarkRead(n)} className="rounded-lg p-2 text-muted hover:bg-ink/[0.05] hover:text-ink" aria-label="Mark as read" title="Mark as read">
                              <CheckCheck className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onDelete(n)}
                            disabled={busyId === n.id}
                            className="rounded-lg p-2 text-muted hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-40"
                            aria-label="Delete notification"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {cursor && (
              <div className="border-t border-line p-4 text-center">
                <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                  Load older notifications
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-full border px-3 py-1.5 text-xs font-bold transition',
        active ? 'border-brand-500 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-line bg-surface text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
