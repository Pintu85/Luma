import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3, Info, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { AdStatusBadge, MetaAdsShell, MetricTile, type MetaAdsContext } from '@/components/metaAds/MetaAdsShell';
import { RangePicker } from '@/components/metaAds/RangePicker';
import { errorMessage, formatDateShort, relativeTime } from '@/lib/utils';
import {
  NOT_AVAILABLE,
  fetchMetaAdsOverview,
  formatAdMoney,
  formatCount,
  formatPercent,
  formatRoas,
  needsReconnect,
  objectiveLabel,
  statusGroup,
  type MetaAdsOverview as Overview,
  type RangeQuery,
} from '@/services/metaAdsApi';

const BRAND = '#6d4aff';
const SKY = '#0ea5e9';
const PINK = '#d946ef';

export function MetaAdsOverview() {
  return (
    <MetaAdsShell title="Meta Ads" description="Spend and results from your connected Meta Ad Account, as Meta reports them.">
      {(ctx) => <OverviewBody ctx={ctx} />}
    </MetaAdsShell>
  );
}

function rangeReady(q: RangeQuery) {
  return q.range !== 'custom' || (Boolean(q.from) && Boolean(q.to) && q.to! >= q.from!);
}

function OverviewBody({ ctx }: { ctx: MetaAdsContext }) {
  const account = ctx.account!;
  const [query, setQuery] = useState<RangeQuery>({ range: '30d' });
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reconnect, setReconnect] = useState(false);

  const load = useCallback(async (refresh = false) => {
    if (!rangeReady(query)) return;
    setLoading(true);
    setError('');
    setReconnect(false);
    try {
      setData(await fetchMetaAdsOverview(account.id, query, refresh));
    } catch (err) {
      setError(errorMessage(err));
      setReconnect(needsReconnect(err));
      if (needsReconnect(err)) void ctx.reloadStatus();
    } finally {
      setLoading(false);
    }
  }, [account.id, query, ctx]);

  useEffect(() => {
    setData(null);
    void load();
    // Reload when the account or the range changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, query]);

  const currency = account.currency;
  const chartData = useMemo(() => (data?.daily ?? []).map((d) => ({ ...d, label: formatDateShort(d.date) })), [data]);
  const comparison = useMemo(
    () => (data?.topCampaigns ?? []).map((c) => ({ name: c.name.length > 22 ? `${c.name.slice(0, 21)}…` : c.name, spend: c.metrics?.spend ?? 0, clicks: c.metrics?.clicks ?? 0 })),
    [data],
  );

  const t = data?.totals;
  return (
    <>
      <RangePicker value={query} onChange={setQuery} />

      {error && (
        <div className="card mb-5">
          <EmptyState icon={AlertTriangle} title="Meta could not return the report" description={error}
            action={reconnect
              ? <Button onClick={() => void ctx.reconnect()}>Reconnect Meta Ads</Button>
              : <Button variant="secondary" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</Button>} />
        </div>
      )}

      {loading && !data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="card h-24 animate-pulse bg-surface2/60" />)}
        </div>
      )}

      {data && t && (
        <div className={loading ? 'opacity-60 transition-opacity' : undefined}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {formatDateShort(data.range.since)} – {formatDateShort(data.range.until)} · times in {account.timezoneName ?? 'the account time zone'} · amounts in {currency}
            </span>
            <span className="flex items-center gap-2">
              Updated {relativeTime(data.fetchedAtUtc)}{data.fromCache ? ' (saved copy)' : ''}
              <Button size="sm" variant="ghost" loading={loading} onClick={() => void load(true)} aria-label="Refresh from Meta"><RefreshCw className="h-4 w-4" /></Button>
            </span>
          </div>

          {(data.stale || data.warning) && (
            <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300/60 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{data.warning}
            </div>
          )}

          {!data.hasDelivery && (
            <div className="mb-4 flex items-start gap-2 rounded-2xl border border-line bg-surface2/50 p-3 text-sm text-muted" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Meta reports no ad delivery in this period: nothing was spent and no ads were shown. Rates such as CTR and CPC have no value without delivery.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Amount spent" value={formatAdMoney(t.spend, currency)} unavailable={t.spend === null} />
            <MetricTile label="Impressions" value={formatCount(t.impressions)} unavailable={t.impressions === null} />
            <MetricTile label="Reach" value={formatCount(t.reach)} unavailable={t.reach === null} hint={t.reach === null && data.stale ? 'Reach cannot be added up from daily values.' : 'People who saw your ads at least once.'} />
            <MetricTile label="Clicks" value={formatCount(t.clicks)} unavailable={t.clicks === null} />
            <MetricTile label="CTR" value={formatPercent(t.ctr)} unavailable={t.ctr === null} hint="Clicks ÷ impressions, from Meta." />
            <MetricTile label="CPC" value={formatAdMoney(t.cpc, currency)} unavailable={t.cpc === null} hint="Cost per click, from Meta." />
            <MetricTile label="CPM" value={formatAdMoney(t.cpm, currency)} unavailable={t.cpm === null} hint="Cost per 1,000 impressions, from Meta." />
            <MetricTile
              label="Leads / purchases"
              value={t.leads === null && t.purchases === null ? NOT_AVAILABLE : `${formatCount(t.leads)} / ${formatCount(t.purchases)}`}
              unavailable={t.leads === null && t.purchases === null}
              hint={t.leads === null && t.purchases === null ? 'Meta reported no lead or purchase results for this period.' : 'Results Meta attributed to your ads.'}
            />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MetricTile label="ROAS" value={formatRoas(t.roas)} unavailable={t.roas === null}
              hint={t.roas === null ? 'Shown only when Meta reports purchase value (pixel or Conversions API set up).' : 'Purchase value ÷ amount spent, from Meta.'} />
            <MetricTile label="Purchase value" value={formatAdMoney(t.purchaseValue, currency)} unavailable={t.purchaseValue === null} />
          </div>

          {chartData.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
              <ChartCard title="Spend over time" description={`Daily amount spent (${currency}).`}>
                <AreaChart data={chartData} margin={{ left: 4, right: 12, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v) => formatAdMoney(Number(v), currency)} />
                  <Area type="monotone" dataKey="spend" name="Spend" stroke={BRAND} fill={BRAND} fillOpacity={0.15} connectNulls={false} />
                </AreaChart>
              </ChartCard>
              <ChartCard title="Impressions and reach" description="Daily impressions and people reached each day.">
                <LineChart data={chartData} margin={{ left: 4, right: 12, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v) => formatCount(Number(v))} />
                  <Legend />
                  <Line type="monotone" dataKey="impressions" name="Impressions" stroke={SKY} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="reach" name="Daily reach" stroke={PINK} dot={false} connectNulls={false} />
                </LineChart>
              </ChartCard>
              <ChartCard title="Click performance" description="Clicks each day.">
                <BarChart data={chartData} margin={{ left: 4, right: 12, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} width={50} allowDecimals={false} />
                  <Tooltip formatter={(v) => formatCount(Number(v))} />
                  <Bar dataKey="clicks" name="Clicks" fill={BRAND} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartCard>
              <ChartCard title="Campaign comparison" description="Spend of your top campaigns in this period.">
                {comparison.length > 0 ? (
                  <BarChart data={comparison} layout="vertical" margin={{ left: 8, right: 16, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={130} />
                    <Tooltip formatter={(v, name) => (name === 'Spend' ? formatAdMoney(Number(v), currency) : formatCount(Number(v)))} />
                    <Bar dataKey="spend" name="Spend" fill={BRAND} radius={[0, 4, 4, 0]} />
                  </BarChart>
                ) : (
                  <p className="flex h-full items-center justify-center text-sm text-muted">No campaign delivered in this period.</p>
                )}
              </ChartCard>
            </div>
          ) : (
            data.hasDelivery && <p className="mt-5 text-sm text-muted">Meta did not return daily figures for this period.</p>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="card p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Top-performing campaigns</h2>
                <Link to="/meta-ads/campaigns" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">All campaigns</Link>
              </div>
              {data.topCampaigns.length === 0 ? (
                <p className="text-sm text-muted">No campaign delivered in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="text-left text-[11px] font-bold uppercase tracking-wide text-muted">
                      <tr><th className="py-2 pr-3">Campaign</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3 text-right">Spent</th><th className="py-2 pr-3 text-right">Clicks</th><th className="py-2 text-right">CTR</th></tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.topCampaigns.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2 pr-3"><Link to={`/meta-ads/campaigns?open=${c.id}`} className="font-semibold text-ink hover:underline">{c.name}</Link><div className="text-xs text-muted">{objectiveLabel(c.objective)}</div></td>
                          <td className="py-2 pr-3"><AdStatusBadge group={statusGroup(c.effectiveStatus, c.status)} /></td>
                          <td className="py-2 pr-3 text-right">{formatAdMoney(c.metrics?.spend, currency)}</td>
                          <td className="py-2 pr-3 text-right">{formatCount(c.metrics?.clicks)}</td>
                          <td className="py-2 text-right">{formatPercent(c.metrics?.ctr)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="card p-5">
              <h2 className="mb-3 text-base font-bold text-ink">Campaign status</h2>
              {data.campaignStatus.length === 0 ? (
                <EmptyState icon={BarChart3} title="No campaigns yet" description="Campaigns in this ad account will show here." className="py-6" />
              ) : (
                <ul className="space-y-2">
                  {data.campaignStatus.map((s) => (
                    <li key={s.status} className="flex items-center justify-between"><AdStatusBadge group={s.status} /><span className="font-bold text-ink">{s.count}</span></li>
                  ))}
                </ul>
              )}
              {ctx.has('meta_ads_ai') && (
                <Link to="/meta-ads/assistant" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">
                  <Sparkles className="h-4 w-4" />Explain these results in plain words
                </Link>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function ChartCard({ title, description, children }: { title: string; description: string; children: React.ReactElement }) {
  return (
    <section className="card p-5">
      <h2 className="text-base font-bold text-ink">{title}</h2>
      <p className="mb-3 text-xs text-muted">{description}</p>
      <div className="h-64">
        {children.type === 'p' ? children : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}
      </div>
    </section>
  );
}
