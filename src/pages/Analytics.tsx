import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarRange,
  Clock,
  ExternalLink,
  Film,
  Info,
  RefreshCw,
  Search,
  Share2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';
import { FacebookGlyph } from '@/components/ui/FacebookGlyph';
import { cn, errorMessage, formatDateShort, formatDateTime, relativeTime } from '@/lib/utils';
import {
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
  STATE_TEXT,
  formatMetric,
  getAnalyticsContent,
  getAnalyticsOverview,
  type AnalyticsAccount,
  type AnalyticsContent,
  type AnalyticsContentPage,
  type AnalyticsKpi,
  type AnalyticsOverview,
  type AnalyticsPlatform,
  type AnalyticsQuery,
  type AnalyticsSeries,
  type PlatformFilter,
  type RangePreset,
} from '@/services/analyticsApi';
import { useAppStore } from '@/store/useAppStore';

const RANGES: Array<{ id: RangePreset; label: string }> = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'custom', label: 'Custom' },
];

const PLATFORMS: Array<{ id: PlatformFilter; label: string }> = [
  { id: 'all', label: 'All platforms' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
];

const SERIES_COLORS: Record<string, string> = {
  ig_reach: '#d946ef',
  fb_unique_viewers: '#3b82f6',
  fb_views: '#0ea5e9',
  fb_engagement: '#3b82f6',
  ig_post_engagement: '#d946ef',
  fb_post_engagement: '#6366f1',
  ig_new_followers: '#d946ef',
  fb_new_followers: '#3b82f6',
  ig_followers_total: '#a21caf',
  fb_followers_total: '#1d4ed8',
};

const KPI_ORDER = ['reach', 'views', 'engagement', 'followers', 'posts', 'reel_views', 'engagement_rate', 'post_engagement_rate', 'new_followers', 'profile_views'];

const SORTS: Array<{ id: string; label: string }> = [
  { id: 'date', label: 'Published' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'reach', label: 'Reach' },
  { id: 'views', label: 'Views' },
  { id: 'engagement_rate', label: 'Eng. rate' },
];

const TYPES = ['all', 'image', 'carousel', 'reel', 'video', 'text', 'link'] as const;

/** Social media analytics from Meta for the user's connected Instagram accounts and Facebook Pages. */
export function Analytics() {
  const businesses = useAppStore((s) => s.businesses);
  const activeBusinessId = useAppStore((s) => s.activeBusinessId);
  const authMode = useAppStore((s) => s.authMode);
  const apiMode = authMode === 'api';

  const [businessId, setBusinessId] = useState<string>('');
  const [businessPicked, setBusinessPicked] = useState(false);
  const [platform, setPlatform] = useState<PlatformFilter>('all');
  const [range, setRange] = useState<RangePreset>('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rangeError, setRangeError] = useState('');

  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [topReels, setTopReels] = useState<AnalyticsContent[]>([]);

  // Follow the active business until the user picks one (or "All businesses").
  useEffect(() => {
    if (!businessPicked) setBusinessId(activeBusinessId || '');
  }, [activeBusinessId, businessPicked]);

  const query = useMemo<AnalyticsQuery | null>(() => {
    if (range === 'custom') {
      if (!from || !to) return null;
      if (to < from) return null;
    }
    return { businessId: businessId || undefined, platform, range, from, to };
  }, [businessId, platform, range, from, to]);

  useEffect(() => {
    if (range !== 'custom') setRangeError('');
    else if (!from || !to) setRangeError('Choose a start date and an end date.');
    else if (to < from) setRangeError('The end date must be on or after the start date.');
    else setRangeError('');
  }, [range, from, to]);

  const load = useCallback(async (refresh = false) => {
    if (!apiMode || !query) return;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await getAnalyticsOverview({ ...query, refresh });
      setOverview(result);
      if (query.platform !== 'facebook' && result.accounts.some((a) => a.platform === 'instagram')) {
        // Served from the server's cache filled by the overview call: no extra request to Meta.
        const reels = await getAnalyticsContent({ ...query, platform: 'instagram', type: 'reel', sort: 'engagement', dir: 'desc', pageSize: 5 }).catch(() => null);
        setTopReels(reels?.items ?? []);
      } else setTopReels([]);
    } catch (err) {
      setError(errorMessage(err) || 'Could not load analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiMode, query]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!apiMode) {
    return (
      <div>
        <PageHeader eyebrow="Insights" icon={BarChart3} title="Analytics" description="Instagram and Facebook performance from Meta." />
        <div className="card">
          <EmptyState icon={BarChart3} title="Analytics needs a Luma account" description="Sign in with your Luma account and connect Instagram or a Facebook Page to see real analytics. Demo mode has no analytics." />
        </div>
      </div>
    );
  }

  const kpis = overview ? [...overview.kpis].sort((a, b) => KPI_ORDER.indexOf(a.key) - KPI_ORDER.indexOf(b.key)) : [];
  const notes = overview ? Array.from(new Set([...overview.notes, ...overview.accounts.flatMap((a) => a.notes)])) : [];
  const fetched = overview?.oldestFetchedAtUtc;
  const anyStale = overview?.accounts.some((a) => a.stale);
  const anyCached = overview?.accounts.some((a) => a.fromCache);

  return (
    <div>
      <PageHeader
        eyebrow="Insights"
        icon={BarChart3}
        title="Analytics"
        description="Reach, engagement, followers and content performance from Meta for your connected Instagram accounts and Facebook Pages. Dates use UTC."
        actions={
          <div className="flex items-center gap-3">
            {fetched && (
              <span className="flex items-center gap-1.5 text-[11.5px] text-muted" title={formatDateTime(fetched)}>
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Updated {relativeTime(fetched)}{anyStale ? ' · stale' : anyCached ? ' · cached' : ' · live'}
              </span>
            )}
            <Button variant="secondary" onClick={() => void load(true)} loading={refreshing} disabled={loading || !query}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
            </Button>
          </div>
        }
      />

      {/* Filters */}
      <div className="card mb-5 flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {PLATFORMS.map((item) => (
              <button key={item.id} type="button" onClick={() => setPlatform(item.id)} className={cn('chip', platform === item.id && 'chip-active')} aria-pressed={platform === item.id}>
                {item.id === 'instagram' && <InstagramGlyph className="h-3.5 w-3.5" />}
                {item.id === 'facebook' && <FacebookGlyph className="h-3.5 w-3.5" />}
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="analytics-business" className="text-xs font-semibold text-muted">Business</label>
            <select
              id="analytics-business"
              className="input h-9 w-auto min-w-[180px] py-1 text-sm"
              value={businessId}
              onChange={(event) => { setBusinessPicked(true); setBusinessId(event.target.value); }}
            >
              <option value="">All businesses</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CalendarRange className="h-4 w-4 text-muted" aria-hidden="true" />
          {RANGES.map((item) => (
            <button key={item.id} type="button" onClick={() => setRange(item.id)} className={cn('chip', range === item.id && 'chip-active')} aria-pressed={range === item.id}>
              {item.label}
            </button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div>
              <label htmlFor="analytics-from" className="label">Start date (UTC)</label>
              <input id="analytics-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="analytics-to" className="label">End date (UTC)</label>
              <input id="analytics-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input" />
            </div>
            {rangeError && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{rangeError}</p>}
          </div>
        )}
        {overview && (
          <p className="text-[11px] text-muted">
            Showing {formatDateShort(overview.range.from)} – {formatDateShort(overview.range.to)} ({overview.range.days} days, UTC)
          </p>
        )}
      </div>

      {loading && !overview ? (
        <LoadingState />
      ) : error && !overview ? (
        <div className="card">
          <EmptyState icon={AlertTriangle} title="Analytics could not be loaded" description={error} action={<Button onClick={() => void load()}>Try again</Button>} />
        </div>
      ) : !overview ? (
        <div className="card">
          <EmptyState icon={CalendarRange} title="Choose a date range" description="Pick a preset or a valid custom range to see analytics." />
        </div>
      ) : overview.accounts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Share2}
            title={platform === 'all' ? 'No social accounts connected' : platform === 'instagram' ? 'No Instagram account connected' : 'No Facebook Page connected'}
            description={`${overview.notes[0] ?? 'Connect Instagram or a Facebook Page to see analytics.'} Analytics uses Meta's insights for professional Instagram accounts and Facebook Pages.`}
            action={<Link to="/social-accounts" className="btn btn-primary">Connect accounts</Link>}
          />
        </div>
      ) : (
        <div className={cn('space-y-5', loading && 'opacity-60 transition-opacity')}>
          {error && <Banner tone="error">{error}</Banner>}

          <AccountStrip accounts={overview.accounts} />

          {/* KPI grid */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {kpis.map((kpi) => <KpiCard key={kpi.key} kpi={kpi} />)}
          </section>

          {/* Trends */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <TrendChart title="Reach over time" description="Instagram reach and Facebook unique viewers per day. Unique counts are shown per day, never added up." series={overview.series.filter((s) => s.group === 'reach')} />
            <TrendChart title="Engagement over time" description="Facebook Page engagement per day, and engagement of posts by the day they were published." series={overview.series.filter((s) => s.group === 'engagement' || s.group === 'post_engagement')} />
            <TrendChart title="Follower growth" description="New followers per day from Meta. Instagram shares this for the last 30 days only." series={overview.series.filter((s) => s.group === 'followers')} />
            <TrendChart title="Follower totals" description="Facebook follower total per day, and the Instagram total Luma records each day it fetches analytics." series={overview.series.filter((s) => s.group === 'followers_total')} />
          </div>

          {overview.platforms.length > 1 && <PlatformComparison overview={overview} />}

          {/* Content performance */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ContentList title="Top-performing posts" icon={TrendingUp} items={overview.topContent} empty="No posts with engagement data in this range." />
            {platform !== 'facebook' && overview.accounts.some((a) => a.platform === 'instagram') ? (
              <ContentList title="Top-performing Reels" icon={Film} items={topReels} empty="No Instagram Reels with engagement data in this range." />
            ) : (
              <ContentList title="Recently published" icon={Clock} items={overview.recentContent} empty="Nothing was published in this range." />
            )}
            <ContentList title="Lowest-performing content" icon={TrendingDown} items={overview.lowContent} empty="Not enough posts with engagement data to compare (needs more than 5)." />
            {platform !== 'facebook' && overview.accounts.some((a) => a.platform === 'instagram') && (
              <ContentList title="Recently published" icon={Clock} items={overview.recentContent} empty="Nothing was published in this range." />
            )}
          </div>

          {query && <ContentTable query={query} reloadKey={overview.generatedAtUtc} />}

          <Definitions definitions={overview.definitions} />
          {notes.length > 0 && (
            <section className="card p-5">
              <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><Info className="h-3.5 w-3.5" /> Notes about this data</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
                {notes.map((note) => <li key={note}>{note}</li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function LoadingState() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="card h-[104px] animate-pulse bg-surface2/60" />)}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="card h-72 animate-pulse bg-surface2/60" />
        <div className="card h-72 animate-pulse bg-surface2/60" />
      </div>
      <p className="text-center text-xs text-muted">Loading insights from Meta… the first load for a range can take a few seconds.</p>
    </div>
  );
}

function Banner({ tone, children }: { tone: 'error' | 'warn' | 'info'; children: React.ReactNode }) {
  return (
    <p
      className={cn(
        'rounded-xl border px-3.5 py-2.5 text-xs',
        tone === 'error' && 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200',
        tone === 'warn' && 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100',
        tone === 'info' && 'border-line bg-surface2/50 text-muted',
      )}
    >
      {children}
    </p>
  );
}

function PlatformIcon({ platform, className }: { platform: AnalyticsPlatform; className?: string }) {
  return platform === 'instagram' ? <InstagramGlyph className={className} /> : <FacebookGlyph className={className} />;
}

function AccountStrip({ accounts }: { accounts: AnalyticsAccount[] }) {
  return (
    <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {accounts.map((account) => {
        const healthy = account.state === 'ok';
        const reconnectTo = account.platform === 'instagram' ? '/instagram' : '/social-accounts';
        return (
          <div key={account.id} className="card flex flex-col gap-2 p-4">
            <div className="flex items-center gap-3">
              {account.pictureUrl ? (
                <img src={account.pictureUrl} alt="" className="h-9 w-9 rounded-full border border-line object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface2"><PlatformIcon platform={account.platform} className="h-4 w-4" /></div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate text-sm font-bold text-ink">
                  <PlatformIcon platform={account.platform} className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{account.name || PLATFORM_LABELS[account.platform]}</span>
                </div>
                <div className="truncate text-[11px] text-muted">{account.businessName}</div>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                  healthy ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
                )}
              >
                {STATE_TEXT[account.state]}
              </span>
            </div>
            {account.message && <p className="text-[11.5px] leading-snug text-muted">{account.message}</p>}
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
              <span>
                {account.fetchedAtUtc ? `Fetched ${relativeTime(account.fetchedAtUtc)}${account.stale ? ' (stale)' : account.fromCache ? ' (cached)' : ''}` : 'Not fetched'}
              </span>
              {account.needsReconnect && (
                <Link to={reconnectTo} className="font-semibold text-brand-600 hover:underline dark:text-brand-300">Reconnect</Link>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function KpiCard({ kpi }: { kpi: AnalyticsKpi }) {
  const showParts = kpi.value === null || kpi.combined;
  return (
    <div className="card flex flex-col p-4" title={kpi.definition}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{kpi.label}</div>
        <span className={cn('rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide', kpi.source === 'calculated' ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'bg-surface2 text-muted')}>
          {kpi.source === 'calculated' ? 'Calculated' : 'Meta'}
        </span>
      </div>
      {kpi.value !== null ? (
        <div className="mt-1.5 text-[22px] font-extrabold tracking-tight text-ink">{formatMetric(kpi.value, kpi.unit)}</div>
      ) : kpi.parts.every((p) => p.value === null) ? (
        <div className="mt-1.5 text-[13px] font-semibold text-muted">Not available</div>
      ) : null}
      {showParts && (
        <ul className="mt-1.5 space-y-1">
          {kpi.parts.map((part) => (
            <li key={part.platform} className="text-[11px] leading-snug">
              <span className="flex items-center gap-1 font-semibold text-ink">
                <PlatformIcon platform={part.platform} className="h-3 w-3" />
                {part.value !== null ? formatMetric(part.value, kpi.unit) : <span className="font-normal text-muted">—</span>}
              </span>
              {part.value === null && part.note && <span className="block text-muted">{part.note}</span>}
            </li>
          ))}
        </ul>
      )}
      {kpi.value !== null && !kpi.combined && kpi.parts[0]?.note && <p className="mt-1 text-[11px] leading-snug text-muted">{kpi.parts[0].note}</p>}
      {kpi.note && <p className="mt-1 text-[11px] leading-snug text-muted">{kpi.note}</p>}
    </div>
  );
}

function TrendChart({ title, description, series }: { title: string; description: string; series: AnalyticsSeries[] }) {
  const data = useMemo(() => {
    const byDate = new Map<string, Record<string, number | string>>();
    for (const s of series) {
      for (const point of s.points) {
        const row = byDate.get(point.date) ?? { date: point.date, label: formatDateShort(point.date) };
        row[s.key] = point.value;
        byDate.set(point.date, row);
      }
    }
    return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }, [series]);
  const snapshotDays = series.reduce((sum, s) => sum + s.snapshotDays, 0);

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-[15px] font-bold tracking-tight text-ink">{title}</h2>
      <p className="mt-0.5 text-xs text-muted">{description}</p>
      {data.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-line px-4 py-8 text-center text-xs text-muted">No daily data for this chart in the selected range yet. Instagram follower totals build up from the days Luma fetches analytics.</p>
      ) : (
        <>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-line" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} allowDecimals={false} tickFormatter={(v) => formatMetric(Number(v))} />
                <Tooltip
                  formatter={(value, name) => [formatMetric(Number(value)), series.find((s) => s.key === name)?.label ?? String(name)]}
                  contentStyle={{ borderRadius: 12, border: '1px solid #e7e7f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} formatter={(value) => series.find((s) => s.key === value)?.label ?? value} />
                {series.map((s) => (
                  <Line key={s.key} type="monotone" dataKey={s.key} name={s.key} stroke={SERIES_COLORS[s.key] ?? '#6d4aff'} strokeWidth={2} dot={data.length < 15} connectNulls={false} strokeDasharray={s.source === 'calculated' ? '5 4' : undefined} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-0.5 text-[10.5px] text-muted">
            {series.map((s) => <p key={s.key}><span className="font-semibold">{s.label}:</span> {s.definition}{s.source === 'calculated' ? ' (calculated, dashed line)' : ''}</p>)}
            {snapshotDays > 0 && <p>{snapshotDays} day(s) come from Luma's stored snapshots because Meta no longer returns them.</p>}
          </div>
        </>
      )}
    </section>
  );
}

function PlatformComparison({ overview }: { overview: AnalyticsOverview }) {
  const rows: Array<{ label: string; pick: (p: AnalyticsOverview['platforms'][number]) => number | null; note?: string }> = [
    { label: 'Followers', pick: (p) => p.followers },
    { label: 'Views', pick: (p) => p.views, note: 'Instagram views vs Facebook page_media_view.' },
    { label: 'Engagement', pick: (p) => p.engagement, note: 'Instagram total_interactions vs Facebook page_post_engagements (defined differently).' },
    { label: 'Published posts', pick: (p) => p.posts },
  ];
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-[15px] font-bold tracking-tight text-ink">Platform comparison</h2>
      <p className="mt-0.5 text-xs text-muted">Each bar shows the platform's share of that row. A dash means Meta did not provide the metric.</p>
      <div className="mt-4 space-y-4">
        {rows.map((row) => {
          const values = overview.platforms.map((p) => ({ platform: p.platform, value: row.pick(p) }));
          const total = values.reduce((sum, v) => sum + (v.value ?? 0), 0);
          return (
            <div key={row.label}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold text-ink">{row.label}</span>
                {row.note && <span className="text-[10.5px] text-muted">{row.note}</span>}
              </div>
              <div className="mt-1.5 space-y-1.5">
                {values.map((v) => (
                  <div key={v.platform} className="flex items-center gap-2 text-[11px]">
                    <span className="flex w-24 shrink-0 items-center gap-1 text-muted"><PlatformIcon platform={v.platform} className="h-3 w-3" /> {PLATFORM_LABELS[v.platform]}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface2">
                      {v.value !== null && total > 0 && (
                        <div className="h-full rounded-full" style={{ width: `${Math.max(2, (v.value / total) * 100)}%`, backgroundColor: v.platform === 'instagram' ? '#d946ef' : '#3b82f6' }} />
                      )}
                    </div>
                    <span className="w-16 shrink-0 text-right font-semibold text-ink">{formatMetric(v.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Thumb({ item }: { item: AnalyticsContent }) {
  return item.thumbnailUrl ? (
    <img src={item.thumbnailUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-lg border border-line object-cover" />
  ) : (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-surface2 text-[9px] font-bold uppercase text-muted">{CONTENT_TYPE_LABELS[item.contentType]}</div>
  );
}

function ContentList({ title, icon: Icon, items, empty }: { title: string; icon: typeof TrendingUp; items: AnalyticsContent[]; empty: string }) {
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><Icon className="h-3.5 w-3.5" aria-hidden="true" /> {title}</h2>
      {items.length === 0 ? (
        <p className="mt-3 text-xs text-muted">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li key={`${item.platform}-${item.id}`} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
              <Thumb item={item} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-ink">{item.caption || '(no caption)'}</div>
                <div className="flex items-center gap-1 text-[10.5px] text-muted">
                  <PlatformIcon platform={item.platform} className="h-3 w-3" /> {CONTENT_TYPE_LABELS[item.contentType]} · {item.publishedAtUtc ? formatDateShort(item.publishedAtUtc) : '—'}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-xs font-bold text-ink">{formatMetric(item.engagement)}</div>
                <div className="text-[10px] text-muted">
                  {item.engagement === null ? 'no data' : item.engagementSource === 'calculated' ? 'engagement (calc.)' : 'engagement'}
                </div>
              </div>
              {item.permalink && (
                <a href={item.permalink} target="_blank" rel="noopener noreferrer" className="shrink-0 text-muted hover:text-ink" aria-label="Open the post">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ContentTable({ query, reloadKey }: { query: AnalyticsQuery; reloadKey: string }) {
  const [type, setType] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [sort, setSort] = useState('date');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AnalyticsContentPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setPage(1), [query, type, appliedSearch, sort, dir]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getAnalyticsContent({ ...query, refresh: false, type, search: appliedSearch, sort, dir, page, pageSize: 10 })
      .then((result) => { if (!cancelled) setData(result); })
      .catch((err) => { if (!cancelled) setError(errorMessage(err) || 'Could not load content.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query, type, appliedSearch, sort, dir, page, reloadKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const toggleSort = (id: string) => {
    if (sort === id) setDir(dir === 'desc' ? 'asc' : 'desc');
    else { setSort(id); setDir('desc'); }
  };

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight text-ink">Content performance</h2>
          <p className="mt-0.5 text-xs text-muted">Every post and Reel published in the range, with the metrics Meta returned. Rows without a metric sort last.</p>
        </div>
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); setAppliedSearch(search); }}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search captions" className="input h-9 w-48 pl-8 text-sm" aria-label="Search captions" />
          </div>
          <Button type="submit" variant="secondary" size="sm">Search</Button>
        </form>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {TYPES.map((t) => (
          <button key={t} type="button" onClick={() => setType(t)} className={cn('chip text-[11px]', type === t && 'chip-active')} aria-pressed={type === t}>
            {t === 'all' ? 'All types' : CONTENT_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}

      <div className={cn('mt-4 overflow-x-auto rounded-xl border border-line', loading && 'opacity-60')}>
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-surface2/60 text-[10px] uppercase tracking-[0.08em] text-muted">
            <tr>
              <th className="px-3 py-2 font-bold">Content</th>
              <th className="px-3 py-2 font-bold">Platform</th>
              <th className="px-3 py-2 font-bold">Type</th>
              {SORTS.map((s) => (
                <th key={s.id} className={cn('px-3 py-2 font-bold', s.id !== 'date' && 'text-right')}>
                  <button type="button" onClick={() => toggleSort(s.id)} className="inline-flex items-center gap-0.5 uppercase hover:text-ink" aria-label={`Sort by ${s.label}`}>
                    {s.label}
                    {sort === s.id && (dir === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data && data.items.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-muted">No content matches these filters in this range.</td></tr>
            )}
            {data?.items.map((item) => (
              <tr key={`${item.platform}-${item.id}`}>
                <td className="max-w-[280px] px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <Thumb item={item} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-ink">{item.caption || '(no caption)'}</div>
                      <div className="flex items-center gap-2 text-[10.5px] text-muted">
                        <span className="truncate">{item.accountName}</span>
                        {item.permalink && <a href={item.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 hover:text-ink">Open <ExternalLink className="h-3 w-3" /></a>}
                      </div>
                      {item.note && <div className="truncate text-[10.5px] text-amber-700 dark:text-amber-300" title={item.note}>{item.note}</div>}
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2"><span className="inline-flex items-center gap-1 text-muted"><PlatformIcon platform={item.platform} className="h-3.5 w-3.5" />{PLATFORM_LABELS[item.platform]}</span></td>
                <td className="px-3 py-2 text-muted">{CONTENT_TYPE_LABELS[item.contentType]}</td>
                <td className="whitespace-nowrap px-3 py-2 text-muted">{item.publishedAtUtc ? formatDateShort(item.publishedAtUtc) : '—'}</td>
                <td className="px-3 py-2 text-right font-semibold text-ink" title={item.engagementSource === 'calculated' ? 'Calculated by Luma' : 'From Meta'}>
                  {formatMetric(item.engagement)}{item.engagementSource === 'calculated' && <span className="ml-0.5 text-[9px] text-muted">calc</span>}
                </td>
                <td className="px-3 py-2 text-right text-ink" title={item.platform === 'facebook' ? 'Facebook unique viewers' : 'Instagram reach'}>{formatMetric(item.reach)}</td>
                <td className="px-3 py-2 text-right text-ink">{formatMetric(item.views)}</td>
                <td className="px-3 py-2 text-right text-ink">{formatMetric(item.engagementRate, 'percent')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
        <span>{data ? `${data.total} item(s)` : loading ? 'Loading…' : ''}</span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page} of {pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </div>
    </section>
  );
}

function Definitions({ definitions }: { definitions: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="card p-5">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left" aria-expanded={open}>
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><Info className="h-3.5 w-3.5" /> How these numbers are calculated</span>
        <span className="text-xs text-muted">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-muted">
          {Object.entries(definitions).map(([key, text]) => <li key={key}>{text}</li>)}
          <li>"Meta" values come straight from Meta's insights. "Calculated" values are derived by Luma from Meta's numbers as described above.</li>
        </ul>
      )}
    </section>
  );
}
