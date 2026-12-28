import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, RefreshCw, RotateCcw, Share2, X } from 'lucide-react';
import {
  cancelFacebookSchedule,
  getFacebookConnectUrl,
  getFacebookPosts,
  listFacebookAccounts,
  retryFacebookSchedule,
  type FacebookAccount,
  type FacebookLog,
  type FacebookSchedule,
} from '@/services/facebookApi';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FacebookGlyph } from '@/components/ui/FacebookGlyph';
import { PageHeader } from '@/components/ui/PageHeader';
import { cn, formatDateTime, truncate } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Tab = 'scheduled' | 'published' | 'failed';

const TABS: { id: Tab; label: string }[] = [
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'published', label: 'Published' },
  { id: 'failed', label: 'Failed' },
];

const STATUS_STYLE: Record<string, string> = {
  connected: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  token_expired: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  revoked: 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
  error: 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
};

const STATUS_LABEL: Record<string, string> = {
  connected: 'Connected',
  token_expired: 'Login expired',
  revoked: 'Access removed',
  error: 'Error',
};

interface Row {
  id: string;
  pageName: string;
  message: string;
  contentType: string;
  when: string;
  error: string | null;
  scheduleId: string | null;
}

export function FacebookManager() {
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const businesses = useAppStore((state) => state.businesses);
  const authMode = useAppStore((state) => state.authMode);
  const toast = useAppStore((state) => state.toast);
  const activeBusiness = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];

  const [accounts, setAccounts] = useState<FacebookAccount[]>([]);
  const [configured, setConfigured] = useState(true);
  const [schedules, setSchedules] = useState<FacebookSchedule[]>([]);
  const [logs, setLogs] = useState<FacebookLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [tab, setTab] = useState<Tab>('scheduled');

  const apiMode = authMode === 'api';

  const load = useCallback(async () => {
    if (!apiMode || !activeBusiness || !GUID.test(activeBusiness.id)) return;
    setLoading(true);
    try {
      const [acc, posts] = await Promise.all([listFacebookAccounts(activeBusiness.id), getFacebookPosts(activeBusiness.id)]);
      setAccounts(acc.accounts);
      setConfigured(acc.configured);
      setSchedules(posts.schedules);
      setLogs(posts.logs);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load Facebook data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiMode, activeBusiness, toast]);

  useEffect(() => { void load(); }, [load]);

  const rows = useMemo<Record<Tab, Row[]>>(() => {
    const fromSchedule = (s: FacebookSchedule): Row => ({
      id: s.id, pageName: s.pageName, message: s.message, contentType: s.contentType,
      when: s.publishedAtUtc ?? s.scheduledAtUtc, error: s.errorMessage, scheduleId: s.id,
    });
    const fromLog = (l: FacebookLog): Row => ({
      id: l.id, pageName: accounts.find((a) => a.id === l.facebookPageAccountId)?.pageName ?? 'Facebook Page',
      message: l.metaPostId ? `Post ${l.metaPostId}` : 'Published from Luma', contentType: l.contentType,
      when: l.createdAtUtc, error: l.errorMessage, scheduleId: null,
    });
    return {
      scheduled: schedules.filter((s) => s.status === 'scheduled' || s.status === 'publishing').map(fromSchedule),
      published: [
        ...schedules.filter((s) => s.status === 'published').map(fromSchedule),
        ...logs.filter((l) => l.status === 'success' || l.status === 'published').map(fromLog),
      ].sort((a, b) => b.when.localeCompare(a.when)),
      failed: [
        ...schedules.filter((s) => s.status === 'failed').map(fromSchedule),
        ...logs.filter((l) => l.status === 'failed' || l.status === 'error').map(fromLog),
      ].sort((a, b) => b.when.localeCompare(a.when)),
    };
  }, [schedules, logs, accounts]);

  const handleConnect = async () => {
    if (!activeBusiness) return;
    setConnecting(true);
    try {
      window.location.assign(await getFacebookConnectUrl(activeBusiness.id));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start Facebook login.', 'error');
      setConnecting(false);
    }
  };

  const act = async (row: Row, kind: 'cancel' | 'retry') => {
    if (!row.scheduleId) return;
    setBusyId(row.id);
    try {
      if (kind === 'cancel') await cancelFacebookSchedule(row.scheduleId);
      else await retryFacebookSchedule(row.scheduleId);
      toast(kind === 'cancel' ? 'Scheduled post cancelled.' : 'Retry queued.', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That did not work.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!activeBusiness) return null;
  const list = rows[tab];
  const stats = [
    { label: 'Pages connected', value: accounts.filter((a) => a.status === 'connected').length, icon: Share2, tone: 'bg-brand-500/10 text-brand-600' },
    { label: 'Scheduled', value: rows.scheduled.length, icon: CalendarClock, tone: 'bg-sky-500/10 text-sky-600' },
    { label: 'Published', value: rows.published.length, icon: CheckCircle2, tone: 'bg-emerald-500/12 text-emerald-600' },
    { label: 'Failed', value: rows.failed.length, icon: AlertTriangle, tone: 'bg-rose-500/12 text-rose-600' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Channel manager"
        icon={Share2}
        title="Facebook Manager"
        description={`Your Facebook Pages and posts for ${activeBusiness.name}: what is scheduled, published and needs attention.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()} loading={loading} disabled={!apiMode}>
              {!loading && <RefreshCw className="h-4 w-4" aria-hidden="true" />}Refresh
            </Button>
            <Button onClick={() => void handleConnect()} loading={connecting} disabled={!apiMode}>
              {!connecting && <FacebookGlyph className="h-4 w-4" aria-hidden="true" />}
              {accounts.length ? 'Connect another Page' : 'Connect Facebook Page'}
            </Button>
          </>
        }
      />

      {!apiMode && (
        <p className="mb-5 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
          Sign in with the Luma API server to connect and manage Facebook Pages.
        </p>
      )}
      {apiMode && !configured && (
        <p className="mb-5 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
          Facebook login is not set up on the server yet (Meta app id and secret are missing).
        </p>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="card flex items-center gap-3 p-4">
            <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', item.tone)}><item.icon className="h-5 w-5" aria-hidden="true" /></span>
            <div>
              <div className="text-xl font-extrabold leading-none text-ink">{item.value}</div>
              <div className="mt-1 text-xs font-semibold text-muted">{item.label}</div>
            </div>
          </div>
        ))}
      </div>

      <section className="card mb-5 p-5" aria-label="Connected Pages">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight text-ink">Your Pages</h2>
          <Link to="/social-accounts" className="text-xs font-bold text-brand-600 hover:underline">Manage connections</Link>
        </div>
        {accounts.length === 0 ? (
          <EmptyState icon={Share2} title="No Facebook Page connected" description="Connect a Page to publish and schedule posts straight from Luma." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {accounts.map((account) => (
              <li key={account.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                {account.pagePictureUrl ? (
                  <img src={account.pagePictureUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1877F2]/10 text-[#1877F2]"><FacebookGlyph className="h-5 w-5" aria-hidden="true" /></span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{account.pageName}</p>
                  <p className="truncate text-xs text-muted">Page ID {account.pageId} · since {formatDateTime(account.connectedAtUtc)}</p>
                </div>
                <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold', STATUS_STYLE[account.status] ?? 'bg-surface2 text-muted')}>
                  {STATUS_LABEL[account.status] ?? account.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5" aria-label="Posts">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold tracking-tight text-ink">Posts</h2>
          <div className="flex gap-1 rounded-full bg-surface2 p-1" role="tablist">
            {TABS.map((item) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn('rounded-full px-3.5 py-1.5 text-xs font-bold transition', tab === item.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
              >
                {item.label} <span className="text-muted">{rows[item.id].length}</span>
              </button>
            ))}
          </div>
        </div>
        {list.length === 0 ? (
          <EmptyState icon={Clock} title={`No ${tab} posts`} description={tab === 'scheduled' ? 'Schedule a post from the AI Post Creator and it will show here.' : 'Nothing here yet.'} />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((row) => (
              <li key={row.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{truncate(row.message || '(no text)', 110)}</p>
                  <p className="mt-0.5 text-xs text-muted">{row.pageName} · {row.contentType.replace('_', ' ')} · {formatDateTime(row.when)}</p>
                  {row.error && <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-300">{row.error}</p>}
                </div>
                {row.scheduleId && (tab === 'scheduled' || tab === 'failed') && (
                  <div className="flex shrink-0 gap-2">
                    {tab === 'failed' && (
                      <Button size="sm" variant="secondary" loading={busyId === row.id} onClick={() => void act(row, 'retry')}>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Retry
                      </Button>
                    )}
                    {tab === 'scheduled' && (
                      <Button size="sm" variant="secondary" loading={busyId === row.id} onClick={() => void act(row, 'cancel')}>
                        <X className="h-3.5 w-3.5" aria-hidden="true" />Cancel
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
