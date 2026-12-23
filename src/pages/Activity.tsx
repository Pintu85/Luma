import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bell, History } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { categoryVisual, platformLabel, STATUS_BADGE } from '@/components/notifications/notificationVisuals';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  categoryLabel,
  dayLabel,
  fetchActivity,
  mergeById,
  NOTIFICATION_CATEGORIES,
  safeAppLink,
  type ActivityItem,
  type NotificationCategory,
} from '@/services/notificationsApi';

const PAGE_SIZE = 30;

/** The history of actions in the account, grouped by day. Separate from notifications, which need attention. */
export function Activity() {
  const authMode = useAppStore((s) => s.authMode);
  const toast = useAppStore((s) => s.toast);
  const [category, setCategory] = useState<NotificationCategory | null>(null);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestKey = useRef(0);

  const load = useCallback(async () => {
    const key = ++requestKey.current;
    setLoading(true);
    setError(null);
    try {
      const page = await fetchActivity({ category, limit: PAGE_SIZE });
      if (key !== requestKey.current) return;
      setItems(page.items);
      setCursor(page.nextCursor);
    } catch (e) {
      if (key === requestKey.current) setError(e instanceof Error ? e.message : 'Activity could not be loaded.');
    } finally {
      if (key === requestKey.current) setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    if (authMode === 'api') void load();
  }, [authMode, load]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchActivity({ category, limit: PAGE_SIZE, before: cursor });
      setItems((current) => mergeById(current, page.items));
      setCursor(page.nextCursor);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Older activity could not be loaded.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  if (authMode !== 'api') {
    return (
      <div>
        <PageHeader title="Activity" icon={History} description="Sign in with the Luma server to see your account activity." />
        <section className="card">
          <EmptyState icon={History} title="Not available in the local demo" description="Activity is recorded from real actions in your Luma account." />
        </section>
      </div>
    );
  }

  const groups: Array<{ label: string; items: ActivityItem[] }> = [];
  for (const a of items) {
    const label = dayLabel(a.createdAtUtc);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(a);
    else groups.push({ label, items: [a] });
  }

  return (
    <div>
      <PageHeader
        title="Activity"
        icon={History}
        eyebrow="Activity center"
        description="A history of what happened in your account: posts published and scheduled, imports, AI creations, payments and connections."
        actions={
          <Link to="/notifications" className="btn btn-secondary">
            <Bell className="h-4 w-4" /> Notifications
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter activity">
        <Chip active={category === null} onClick={() => setCategory(null)}>All</Chip>
        {NOTIFICATION_CATEGORIES.map((c) => (
          <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
            {c.label}
          </Chip>
        ))}
      </div>

      {loading ? (
        <section className="card space-y-5 p-5" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-4">
              <div className="h-9 w-9 animate-pulse rounded-full bg-ink/[0.06]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-ink/[0.06]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-ink/[0.04]" />
              </div>
            </div>
          ))}
        </section>
      ) : error ? (
        <section className="card">
          <EmptyState icon={AlertTriangle} title="Activity could not be loaded" description={error} action={<Button variant="secondary" onClick={() => void load()}>Try again</Button>} />
        </section>
      ) : items.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={History}
            title={category ? 'No activity in this category' : 'No activity yet'}
            description="Publishing, scheduling, imports, AI creations, payments and connections are recorded here as they happen."
          />
        </section>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.label} className="card p-5">
              <h2 className="mb-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{group.label}</h2>
              <ol className="relative space-y-5 border-l border-line pl-6">
                {group.items.map((a) => {
                  const visual = categoryVisual(a.category);
                  const Icon = visual.icon;
                  const status = a.status ? STATUS_BADGE[a.status] : null;
                  const link = safeAppLink(a.link);
                  return (
                    <li key={a.id} className="relative">
                      <span className={cn('absolute -left-[42px] top-0 flex h-8 w-8 items-center justify-center rounded-full ring-4 ring-surface', visual.className)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-ink">{a.title}</span>
                            {status && <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', status.className)}>{status.label}</span>}
                          </div>
                          <p className="mt-0.5 text-sm leading-relaxed text-muted">{a.description}</p>
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted">
                            <span>{new Date(a.createdAtUtc).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
                            <span>{categoryLabel(a.category)}</span>
                            {platformLabel(a.platform) && <span>{platformLabel(a.platform)}</span>}
                            {a.businessName && <span>{a.businessName}</span>}
                          </div>
                        </div>
                        {link && (
                          <Link to={link} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-600 hover:bg-brand-500/10 dark:text-brand-300">
                            View <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {cursor && (
            <div className="text-center">
              <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                Load older activity
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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
