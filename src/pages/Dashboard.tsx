import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Lightbulb,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserPlus,
  Wand2,
} from 'lucide-react';
import dashboardSeed from '@/data/dashboard.json';
import { getMetaInsights } from '@/services/metaApi';
import type { MetaInsightsResponse } from '@/services/metaApi';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';
import { PostCreative } from '@/components/creative/PostCreative';
import { formatDate, formatDateShort, formatTime, firstName } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { AISuggestion, DashboardData, PerformancePoint } from '@/types';

const dashboardData = dashboardSeed as unknown as DashboardData;

type MetricKey = 'engagement' | 'reach' | 'followers';

const METRICS: Record<MetricKey, { label: string; short: string; unit: string; description: string }> = {
  engagement: { label: 'Engagement rate', short: 'Engagement', unit: '%', description: 'Interactions as a share of reach' },
  reach: { label: 'Reach', short: 'Reach', unit: 'K', description: 'Accounts reached in thousands' },
  followers: { label: 'Followers', short: 'Followers', unit: 'K', description: 'Total followers in thousands' },
};

function formatMetricValue(value: number, metric: MetricKey): string {
  if (metric === 'engagement') return `${value.toFixed(1)}%`;
  return `${value.toFixed(1)}K`;
}

function ChartTooltip({ active, payload, label, metric }: any) {
  if (!active || !payload || payload.length === 0) return null;
  const value = Number(payload[0].value);
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-lift">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Week {String(label).replace('W', '')}</div>
      <div className="mt-1 flex items-center gap-2 text-sm font-bold text-ink">
        <span className="h-2 w-2 rounded-full bg-brand-500" />
        {METRICS[metric as MetricKey].label}: {formatMetricValue(value, metric as MetricKey)}
      </div>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  helper: string;
  icon: ComponentType<{ className?: string }>;
  iconClass: string;
  progress?: number;
}

function StatCard({ label, value, helper, icon: Icon, iconClass, progress }: StatCardProps) {
  return (
    <div className="card card-hover p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="text-[12.5px] font-semibold text-muted">{label}</div>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
          <Icon className="h-[17px] w-[17px]" />
        </span>
      </div>
      <div className="mt-2.5 text-[30px] font-extrabold leading-none tracking-[-0.04em] text-ink sm:text-[32px]">{value}</div>
      {typeof progress === 'number' && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-300 transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
      <div className="mt-2.5 text-[11.5px] leading-relaxed text-muted">{helper}</div>
    </div>
  );
}

function suggestionLink(suggestion: AISuggestion): string {
  if (suggestion.kind === 'post') {
    return `/post-creator?topic=${encodeURIComponent(suggestion.topic)}&category=${encodeURIComponent(suggestion.category)}`;
  }
  const duration = suggestion.id === 'sug-1' ? '30' : '15';
  const style = suggestion.id === 'sug-4' ? 'Educational' : 'Promotional';
  return `/reel-creator?topic=${encodeURIComponent(suggestion.topic)}&category=${encodeURIComponent(suggestion.category)}&style=${style}&duration=${duration}`;
}

export function Dashboard() {
  const navigate = useNavigate();
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const settings = useAppStore((state) => state.settings);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const isDemoData = dataMode === 'demo';

  const [metric, setMetric] = useState<MetricKey>('engagement');
  const [suggestionOffset, setSuggestionOffset] = useState(0);
  const [liveInsights, setLiveInsights] = useState<MetaInsightsResponse | null>(null);

  useEffect(() => {
    if (authMode !== 'api' || isDemoData) {
      setLiveInsights(null);
      return;
    }
    let cancelled = false;
    getMetaInsights(activeBusinessId)
      .then((res) => {
        if (!cancelled) setLiveInsights(res);
      })
      .catch(() => {
        if (!cancelled) setLiveInsights(null);
      });
    return () => {
      cancelled = true;
    };
  }, [authMode, isDemoData, activeBusinessId]);

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];
  const businessId = activeBusiness?.id ?? '';

  const bizPosts = useMemo(() => posts.filter((post) => post.businessId === businessId), [posts, businessId]);
  const bizReels = useMemo(() => reels.filter((reel) => reel.businessId === businessId), [reels, businessId]);

  const scheduledPosts = bizPosts.filter((post) => post.status === 'scheduled');
  const publishedPosts = bizPosts.filter((post) => post.status === 'published');
  const scheduledContent = [
    ...bizPosts.filter((post) => post.status === 'scheduled' && post.scheduledAt),
    ...bizReels.filter((reel) => reel.status === 'scheduled' && reel.scheduledAt),
  ].sort((a, b) => new Date(a.scheduledAt ?? 0).getTime() - new Date(b.scheduledAt ?? 0).getTime());

  const recentContent = [
    ...bizPosts.map((post) => ({ item: post, updatedAt: post.updatedAt })),
    ...bizReels.map((reel) => ({ item: reel, updatedAt: reel.updatedAt })),
  ]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 4)
    .map((entry) => entry.item);

  const nextScheduledPost = [...scheduledPosts].sort(
    (a, b) => new Date(a.scheduledAt ?? 0).getTime() - new Date(b.scheduledAt ?? 0).getTime(),
  )[0];

  const performance = dashboardData.performance as PerformancePoint[];
  const firstPoint = performance[0]?.[metric] ?? 0;
  const lastPoint = performance[performance.length - 1]?.[metric] ?? 0;
  const change = firstPoint > 0 ? Math.round(((lastPoint - firstPoint) / firstPoint) * 100) : 0;

  const suggestions = dashboardData.suggestions;
  const shownSuggestions = [0, 1, 2].map((index) => suggestions[(suggestionOffset + index) % suggestions.length]);

  if (!activeBusiness) return null;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayLabel = formatDate(new Date().toISOString(), { weekday: 'long', month: 'long', day: 'numeric' });
  const credits = settings.ai.credits;

  const quickActions = [
    {
      label: 'Create Instagram Post',
      icon: ImageIcon,
      primary: true,
      onClick: () => navigate('/post-creator'),
    },
    {
      label: 'Create Instagram Reel',
      icon: Film,
      primary: false,
      onClick: () => navigate('/reel-creator'),
    },
    {
      label: 'Generate Caption',
      icon: Wand2,
      primary: false,
      onClick: () => navigate('/assistant?prompt=Create%20a%20promotional%20caption%20for%20my%20new%20product'),
    },
    {
      label: 'Generate Content Ideas',
      icon: Lightbulb,
      primary: false,
      onClick: () => navigate('/assistant?prompt=Give%20me%2010%20Instagram%20post%20ideas%20for%20my%20business'),
    },
  ];

  return (
    <div>
      {/* Greeting and quick actions */}
      <div className="mb-6 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <div className="eyebrow mb-2">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {todayLabel}
          </div>
          <h1 className="text-[27px] font-extrabold leading-tight tracking-[-0.035em] text-ink sm:text-[34px]">
            {greeting}, {firstName(settings.profile.fullName)}.
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted sm:text-[15px]">
            <span>Here is how</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <BusinessAvatar business={activeBusiness} size="xs" />
              {activeBusiness.name}
            </span>
            <span>is showing up this week.</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.label}
                variant={action.primary ? 'primary' : 'secondary'}
                size="sm"
                className="h-10 w-full justify-start px-3.5 sm:w-auto"
                onClick={action.onClick}
              >
                <Icon className={`h-4 w-4 ${action.primary ? '' : 'text-brand-600 dark:text-brand-300'}`} aria-hidden="true" />
                {action.label}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Overview cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total Posts Created"
          value={bizPosts.length}
          helper={`${publishedPosts.length} published · ${bizPosts.filter((post) => post.status === 'draft').length} drafts`}
          icon={ImageIcon}
          iconClass="bg-brand-500/10 text-brand-600 dark:text-brand-300"
        />
        <StatCard
          label="Reels Created"
          value={bizReels.length}
          helper={`${bizReels.filter((reel) => reel.status === 'published').length} published · ${bizReels.filter((reel) => reel.status === 'draft').length} drafts`}
          icon={Film}
          iconClass="bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300"
        />
        <StatCard
          label="Scheduled Posts"
          value={scheduledPosts.length}
          helper={
            nextScheduledPost?.scheduledAt
              ? `Next planned ${formatDateShort(nextScheduledPost.scheduledAt)} at ${formatTime(nextScheduledPost.scheduledAt)}`
              : 'Nothing queued for this brand yet'
          }
          icon={CalendarClock}
          iconClass="bg-amber-500/12 text-amber-600 dark:text-amber-300"
        />
        <StatCard
          label="Published Posts"
          value={publishedPosts.length}
          helper={isDemoData ? 'Marked as published (demo)' : 'Published posts in your library'}
          icon={CheckCircle2}
          iconClass="bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"
        />
        <StatCard
          label="AI Credits Remaining"
          value={credits}
          helper={credits > 0 ? 'One credit per AI generation' : 'No credits left. Top up in Settings.'}
          icon={Sparkles}
          iconClass="bg-violet-500/12 text-violet-600 dark:text-violet-300"
          progress={(credits / 50) * 100}
        />
      </div>

      {/* Chart + AI suggestions */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Social media performance overview">
          {isDemoData ? (
            <>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Performance overview</h2>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-amber-700 dark:text-amber-200">Sample data</span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">
                    {METRICS[metric].description} · last 12 weeks
                  </p>
                </div>
                <div className="inline-flex w-fit shrink-0 rounded-xl border border-line bg-surface2 p-1" role="tablist" aria-label="Performance metric">
                  {(Object.keys(METRICS) as MetricKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={metric === key}
                      onClick={() => setMetric(key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 ${
                        metric === key ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {METRICS[key].short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 h-[270px] w-full sm:h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={performance} margin={{ top: 10, right: 6, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id="lumaArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgb(var(--brand-500))" stopOpacity={0.32} />
                        <stop offset="70%" stopColor="rgb(var(--brand-500))" stopOpacity={0.06} />
                        <stop offset="100%" stopColor="rgb(var(--brand-500))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(128,128,155,0.18)" strokeDasharray="3 4" />
                    <XAxis
                      dataKey="week"
                      tickLine={false}
                      axisLine={false}
                      dy={8}
                      tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={46}
                      tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }}
                      tickFormatter={(value) => (metric === 'engagement' ? `${value}%` : `${value}K`)}
                    />
                    <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: '#9a82ff', strokeWidth: 1, strokeDasharray: '4 4' }} />
                    <Area
                      type="monotone"
                      dataKey={metric}
                      stroke="rgb(var(--brand-600))"
                      strokeWidth={2.6}
                      fill="url(#lumaArea)"
                      activeDot={{ r: 5, strokeWidth: 3, stroke: '#ffffff', fill: 'rgb(var(--brand-600))' }}
                      dot={false}
                      isAnimationActive
                      animationDuration={650}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {change >= 0 ? '+' : ''}
                    {change}%
                  </span>
                  <span className="text-muted">since week 1</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                  <span className="h-2 w-2 rounded-full bg-brand-500" aria-hidden="true" />
                  {METRICS[metric].label} · {formatMetricValue(lastPoint, metric)} now
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Performance overview</h2>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-700 dark:text-emerald-200">
                      Live
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">
                    Daily Instagram reach · last 7 days from Meta Graph API
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => navigate('/instagram')}>
                  Open Instagram Manager
                </Button>
              </div>

              {liveInsights?.available && liveInsights.daily.length > 0 ? (
                <>
                  <div className="mt-4 h-[270px] w-full sm:h-[290px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={liveInsights.daily} margin={{ top: 10, right: 6, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="lumaAreaLive" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                            <stop offset="70%" stopColor="#10b981" stopOpacity={0.05} />
                            <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="rgba(128,128,155,0.18)" strokeDasharray="3 4" />
                        <XAxis dataKey="day" tickLine={false} axisLine={false} dy={8} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} />
                        <YAxis tickLine={false} axisLine={false} width={46} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="reach" stroke="#10b981" strokeWidth={2.6} fill="url(#lumaAreaLive)" activeDot={{ r: 5 }} dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs font-semibold text-muted">
                    <span>Total reach: {liveInsights.reach.toLocaleString()}</span>
                    <span>Engaged accounts: {liveInsights.accountsEngaged.toLocaleString()}</span>
                  </div>
                </>
              ) : (
                <div className="mt-4 flex h-[270px] flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface2/30 px-4 text-center sm:h-[290px]">
                  <TrendingUp className="h-6 w-6 text-muted" aria-hidden="true" />
                  <p className="text-sm font-bold text-ink">No live Instagram insights yet</p>
                  <p className="max-w-sm text-xs leading-relaxed text-muted">
                    {liveInsights?.message ?? 'Reconnect Instagram on the Instagram Manager page to grant instagram_manage_insights and load real reach data.'}
                  </p>
                </div>
              )}
            </>
          )}
        </section>

        <section className="card min-w-0 p-5 sm:p-6" aria-label="AI content suggestions">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">AI content suggestions</h2>
              </div>
              <p className="mt-1.5 text-[13px] text-muted">
                {isDemoData ? `Sample angles for ${activeBusiness.name}.` : `Generate tailored ideas for ${activeBusiness.name}.`}
              </p>
            </div>
            {isDemoData && (
              <button
                type="button"
                onClick={() => setSuggestionOffset((previous) => (previous + 3) % suggestions.length)}
                className="icon-btn h-9 w-9 shrink-0 border border-line bg-surface"
                aria-label="Show different suggestions"
                title="Show different suggestions"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            )}
          </div>

          {isDemoData ? (
            <div className="mt-4 flex flex-col gap-2.5">
              {shownSuggestions.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => navigate(suggestionLink(suggestion))}
                  className="group flex w-full flex-col gap-1.5 rounded-2xl border border-line bg-surface2/50 p-3.5 text-left transition hover:border-brand-200 hover:bg-brand-50/50 hover:shadow-soft dark:hover:border-brand-500/30 dark:hover:bg-white/[0.04]"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-brand-700 shadow-[0_1px_2px_rgba(20,18,40,0.05)] dark:bg-white/[0.06] dark:text-brand-200">
                      {suggestion.kind === 'reel' ? <Film className="h-3 w-3" aria-hidden="true" /> : <ImageIcon className="h-3 w-3" aria-hidden="true" />}
                      {suggestion.tag}
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden="true" />
                  </span>
                  <span className="text-[13.5px] font-bold text-ink">{suggestion.title}</span>
                  <span className="text-xs leading-relaxed text-muted">{suggestion.description}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    About {suggestion.minutes} min
                    <span className="ml-auto text-brand-600 opacity-0 transition group-hover:opacity-100 dark:text-brand-300">Use idea →</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-line bg-surface2/30 px-4 py-8 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
                <Lightbulb className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-ink">No static suggestions in Real mode</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                Use the AI Content Assistant to generate live post and Reel ideas tailored to {activeBusiness.name}.
              </p>
              <Button
                size="sm"
                className="mt-4"
                onClick={() => navigate('/assistant?prompt=Give%20me%205%20fresh%20Instagram%20content%20ideas%20for%20my%20business')}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Ask AI Assistant
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* Recent + upcoming */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Recent content">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Recent content</h2>
              <p className="mt-1 text-[13px] text-muted">Your latest posts and reels for this business.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/library')}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-600 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300 dark:hover:bg-white/5"
            >
              Open library
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentContent.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="Nothing here yet"
              description="Create your first post or reel for this business. It will show up here."
              action={
                <Button size="sm" onClick={() => navigate('/post-creator')}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Create a post
                </Button>
              }
            />
          ) : (
            <div className="mt-3 flex flex-col">
              {recentContent.map((item) => {
                const isPost = item.type === 'post';
                const itemBusiness = businesses.find((business) => business.id === item.businessId) ?? activeBusiness;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(isPost ? `/post-creator?id=${item.id}` : `/reel-creator?id=${item.id}`)}
                    className="group flex w-full items-center gap-3.5 border-b border-line py-3.5 text-left transition last:border-b-0 last:pb-0 first:pt-1 hover:bg-ink/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 sm:gap-4"
                    title={isPost ? 'Edit post' : 'Edit reel'}
                  >
                    <div className="relative h-[62px] w-[62px] shrink-0 overflow-hidden rounded-xl bg-surface2 shadow-soft ring-1 ring-black/[0.04]">
                      {isPost ? (
                        <PostCreative design={item.design} business={itemBusiness} mini />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center" style={{ background: item.coverGradient }}>
                          <Film className="h-5 w-5 text-white/90" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-ink group-hover:text-brand-700 dark:group-hover:text-brand-200">{item.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span className="font-semibold text-ink/70">{isPost ? 'Post' : 'Reel'}</span>
                        <span className="text-muted/50">·</span>
                        <span>{item.category}</span>
                        <span className="text-muted/50">·</span>
                        <span>{formatDateShort(item.updatedAt)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={item.status} />
                      <ArrowRight className="hidden h-4 w-4 text-muted/50 transition group-hover:translate-x-0.5 group-hover:text-brand-600 sm:block" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="card min-w-0 p-5 sm:p-6" aria-label="Upcoming scheduled posts">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Upcoming schedule</h2>
              <p className="mt-1 text-[13px] text-muted">Posts and reels queued to go live.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/calendar')}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-600 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300 dark:hover:bg-white/5"
            >
              Calendar
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {scheduledContent.length === 0 ? (
            <EmptyState
              icon={CalendarPlus}
              title="Your calendar is clear"
              description="Schedule a post or reel and it will appear here with its go-live time."
              action={
                <Button size="sm" onClick={() => navigate('/calendar')}>
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  Open calendar
                </Button>
              }
            />
          ) : (
            <div className="mt-4 flex flex-col gap-2.5">
              {scheduledContent.slice(0, 4).map((item) => {
                const date = new Date(item.scheduledAt ?? '');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.type === 'post' ? `/post-creator?id=${item.id}` : `/reel-creator?id=${item.id}`)}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface2/40 p-2.5 text-left transition hover:border-brand-200 hover:bg-brand-50/40 dark:hover:border-brand-500/30 dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-xl bg-surface shadow-soft ring-1 ring-line">
                      <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-brand-600 dark:text-brand-300">
                        {formatDate(item.scheduledAt, { month: 'short' })}
                      </span>
                      <span className="text-lg font-extrabold leading-none text-ink">{formatDate(date.toISOString(), { day: 'numeric' })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-ink">{item.title}</div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                        {item.type === 'post' ? <ImageIcon className="h-3 w-3" aria-hidden="true" /> : <Film className="h-3 w-3" aria-hidden="true" />}
                        {formatTime(item.scheduledAt)} · {item.type === 'post' ? 'Post' : 'Reel'}
                      </div>
                    </div>
                    <TypeBadge kind={item.type} withLabel={false} className="bg-surface shadow-soft" />
                  </button>
                );
              })}
              {scheduledContent.length > 4 && (
                <button
                  type="button"
                  onClick={() => navigate('/calendar')}
                  className="mt-1 w-full rounded-xl py-2 text-center text-xs font-bold text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-white/5"
                >
                  View all {scheduledContent.length} scheduled items
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
