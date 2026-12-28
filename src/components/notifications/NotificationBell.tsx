import type { ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, CalendarDays, Info, Settings2, Sparkles, TrendingUp, WifiOff } from 'lucide-react';
import { cn, relativeTime } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useNotificationStore } from '@/store/useNotificationStore';
import { safeAppLink, type ServerNotification } from '@/services/notificationsApi';
import { categoryVisual, platformLabel } from '@/components/notifications/notificationVisuals';
import type { AppNotification } from '@/types';

const DEMO_STYLES: Record<AppNotification['type'], { icon: ComponentType<{ className?: string }>; className: string }> = {
  ai: { icon: Sparkles, className: 'bg-brand-500/10 text-brand-600 dark:text-brand-300' },
  calendar: { icon: CalendarDays, className: 'bg-amber-500/12 text-amber-600 dark:text-amber-300' },
  performance: { icon: TrendingUp, className: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
  system: { icon: Info, className: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
};

interface Row {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  link: string | null;
  meta: string | null;
  icon: ComponentType<{ className?: string }>;
  iconClass: string;
}

function fromServer(n: ServerNotification): Row {
  const visual = categoryVisual(n.category);
  const meta = [platformLabel(n.platform), n.businessName].filter(Boolean).join(' · ') || null;
  return { id: n.id, title: n.title, body: n.message, createdAt: n.createdAtUtc, read: n.isRead, link: safeAppLink(n.link), meta, icon: visual.icon, iconClass: visual.className };
}

function fromDemo(n: AppNotification): Row {
  const style = DEMO_STYLES[n.type] ?? DEMO_STYLES.system;
  return { id: n.id, title: n.title, body: n.body, createdAt: n.createdAt, read: n.read, link: n.link ?? null, meta: null, icon: style.icon, iconClass: style.className };
}

/**
 * The bell in the top bar. Signed in to the API with real data: the server's notifications, live over
 * SignalR. Demo mode: the sample notifications kept in this browser.
 */
export function NotificationBell({ open, onToggle, onClose }: { open: boolean; onToggle: () => void; onClose: () => void }) {
  const navigate = useNavigate();
  const authMode = useAppStore((s) => s.authMode);
  const dataMode = useAppStore((s) => s.dataMode);
  const demoItems = useAppStore((s) => s.notifications);
  const markDemoRead = useAppStore((s) => s.markNotificationRead);
  const markAllDemoRead = useAppStore((s) => s.markAllNotificationsRead);

  const live = authMode === 'api' && dataMode === 'real';
  const recent = useNotificationStore((s) => s.recent);
  const unreadLive = useNotificationStore((s) => s.unreadCount);
  const loaded = useNotificationStore((s) => s.loaded);
  const error = useNotificationStore((s) => s.error);
  const status = useNotificationStore((s) => s.status);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  const rows = live ? recent.map(fromServer) : demoItems.map(fromDemo);
  const unread = live ? unreadLive : demoItems.filter((n) => !n.read).length;
  const badge = unread > 99 ? '99+' : String(unread);

  const openRow = (row: Row) => {
    if (!row.read) {
      if (live) void markRead(row.id);
      else markDemoRead(row.id);
    }
    onClose();
    if (row.link) navigate(row.link);
  };

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="icon-btn relative h-9 w-9 sm:h-10 sm:w-10"
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-canvas">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <motion.div
          initial={{ opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.15 }}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(calc(100vw-1.5rem),380px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
          role="menu"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                Notifications
                {live && status === 'reconnecting' && (
                  <span title="Reconnecting for live updates" className="text-amber-500">
                    <WifiOff className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
              <div className="text-[11px] text-muted">{unread > 0 ? `${unread} unread` : 'You are all caught up'}</div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => (live ? void markAllRead() : markAllDemoRead())}
                disabled={unread === 0}
                className="rounded-lg px-2 py-1 text-[11px] font-bold text-brand-600 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-300 dark:hover:bg-white/5"
              >
                Mark all as read
              </button>
              {live && (
                <button
                  type="button"
                  onClick={() => go('/settings?tab=notifications')}
                  className="rounded-lg p-1.5 text-muted transition hover:bg-ink/[0.05] hover:text-ink"
                  aria-label="Notification settings"
                  title="Notification settings"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {live && !loaded && !error ? (
            <div className="space-y-3 px-4 py-4" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3">
                  <div className="h-8 w-8 animate-pulse rounded-xl bg-ink/[0.06]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-2/3 animate-pulse rounded bg-ink/[0.06]" />
                    <div className="h-3 w-full animate-pulse rounded bg-ink/[0.04]" />
                  </div>
                </div>
              ))}
            </div>
          ) : live && error && rows.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted">Notifications could not be loaded. {error}</div>
          ) : rows.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted">No notifications yet.</div>
          ) : (
            <div className="scroll-thin max-h-[min(60vh,400px)] overflow-y-auto">
              {rows.map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.id}
                    type="button"
                    role="menuitem"
                    onClick={() => openRow(row)}
                    className={cn(
                      'flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition last:border-b-0 hover:bg-ink/[0.03]',
                      !row.read && 'bg-brand-500/[0.03]',
                    )}
                  >
                    <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', row.iconClass)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-semibold leading-snug text-ink">{row.title}</span>
                        {!row.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted">{row.body}</span>
                      <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-muted/80">
                        {relativeTime(row.createdAt)}
                        {row.meta ? ` · ${row.meta}` : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {live && (
            <div className="grid grid-cols-2 border-t border-line text-center text-xs font-bold">
              <button type="button" onClick={() => go('/notifications')} className="px-3 py-2.5 text-brand-600 transition hover:bg-ink/[0.03] dark:text-brand-300">
                View all notifications
              </button>
              <button type="button" onClick={() => go('/activity')} className="border-l border-line px-3 py-2.5 text-muted transition hover:bg-ink/[0.03] hover:text-ink">
                Activity history
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
