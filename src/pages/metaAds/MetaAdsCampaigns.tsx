import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Megaphone, Pause, Play, Plus, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { AdStatusBadge, MetaAdsShell, type MetaAdsContext } from '@/components/metaAds/MetaAdsShell';
import { RangePicker } from '@/components/metaAds/RangePicker';
import { errorMessage, formatDate, formatDateShort } from '@/lib/utils';
import { ApiError } from '@/services/apiClient';
import {
  STATUS_FILTERS,
  fetchMetaAdsCampaign,
  fetchMetaAdsCampaigns,
  formatAdMoney,
  formatCount,
  formatPercent,
  needsReconnect,
  objectiveLabel,
  setMetaAdsCampaignStatus,
  statusGroup,
  type MetaAdAccount,
  type MetaAdsCampaign,
  type MetaAdsCampaignDetail,
  type MetaAdsCampaignList,
  type RangeQuery,
} from '@/services/metaAdsApi';
import { useAppStore } from '@/store/useAppStore';

export function MetaAdsCampaigns() {
  return (
    <MetaAdsShell
      title="Campaigns"
      description="Campaigns in the selected ad account, with results for the chosen period."
      actions={(ctx) => ctx.has('meta_ads_manage') && (
        <Link to="/meta-ads/new" className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4"><Plus className="h-4 w-4" />New campaign</Link>
      )}
    >
      {(ctx) => <CampaignsBody ctx={ctx} />}
    </MetaAdsShell>
  );
}

function rangeReady(q: RangeQuery) {
  return q.range !== 'custom' || (Boolean(q.from) && Boolean(q.to) && q.to! >= q.from!);
}

function budgetText(c: { dailyBudget: number | null; lifetimeBudget: number | null }, currency: string) {
  if (c.dailyBudget !== null) return `${formatAdMoney(c.dailyBudget, currency)} / day`;
  if (c.lifetimeBudget !== null) return `${formatAdMoney(c.lifetimeBudget, currency)} lifetime`;
  return 'Set on ad sets';
}

function CampaignsBody({ ctx }: { ctx: MetaAdsContext }) {
  const account = ctx.account!;
  const toast = useAppStore((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState<RangeQuery>({ range: '30d' });
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [data, setData] = useState<MetaAdsCampaignList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(params.get('open'));
  const [pending, setPending] = useState<{ campaign: MetaAdsCampaign; target: 'PAUSED' | 'ACTIVE' } | null>(null);
  const [changing, setChanging] = useState(false);

  const load = useCallback(async () => {
    if (!rangeReady(query)) return;
    setLoading(true);
    setError('');
    try {
      setData(await fetchMetaAdsCampaigns(account.id, query, appliedSearch, status));
    } catch (err) {
      setError(errorMessage(err));
      if (needsReconnect(err)) void ctx.reloadStatus();
    } finally {
      setLoading(false);
    }
  }, [account.id, query, appliedSearch, status, ctx]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, query, appliedSearch, status]);

  // Search as the user types, after a short pause.
  useEffect(() => {
    const t = window.setTimeout(() => setAppliedSearch(search.trim()), 350);
    return () => window.clearTimeout(t);
  }, [search]);

  const closeDetail = () => {
    setOpenId(null);
    if (params.has('open')) {
      params.delete('open');
      setParams(params, { replace: true });
    }
  };

  const applyStatus = async (confirmSpend: boolean) => {
    if (!pending) return;
    setChanging(true);
    try {
      const result = await setMetaAdsCampaignStatus(account.id, pending.campaign.id, pending.target, confirmSpend);
      toast(result.status === 'PAUSED' ? 'Meta confirmed the campaign is paused.' : 'Meta confirmed the campaign is on.', 'success');
      setPending(null);
      void load();
    } catch (err) {
      // A refusal from Meta is shown as an error; Luma never shows the new status unless Meta confirmed it.
      toast(err instanceof ApiError ? err.message : errorMessage(err), 'error');
      if (needsReconnect(err)) void ctx.reloadStatus();
      setPending(null);
    } finally {
      setChanging(false);
    }
  };

  const canManage = ctx.has('meta_ads_manage') && account.canManage;
  const currency = data?.currency ?? account.currency;

  return (
    <>
      <RangePicker value={query} onChange={setQuery} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search campaigns</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input className="input w-full pl-9" placeholder="Search by name or ID" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} wrapperClassName="sm:w-48">
          {STATUS_FILTERS.map((s) => <option key={s} value={s}>{s === 'all' ? 'All statuses' : s}</option>)}
        </Select>
        <Button variant="secondary" loading={loading} onClick={() => void load()}><RefreshCw className="h-4 w-4" />Refresh</Button>
      </div>

      {ctx.has('meta_ads_manage') && !account.canManage && (
        <p className="mb-4 rounded-2xl border border-line bg-surface2/50 p-3 text-sm text-muted">
          This ad account was connected without campaign management. <button type="button" className="font-semibold text-brand-600 underline dark:text-brand-300" onClick={() => void ctx.reconnect()}>Reconnect</button> and allow it to pause, resume and create campaigns.
        </p>
      )}

      {error && (
        <div className="card mb-4"><EmptyState icon={AlertTriangle} title="Could not load campaigns" description={error}
          action={<Button variant="secondary" onClick={() => void load()}>Try again</Button>} /></div>
      )}

      {loading && !data && <div className="card h-72 animate-pulse bg-surface2/60" aria-busy="true" />}

      {data && (
        <div className="card overflow-hidden">
          {data.warning && <p className="border-b border-line bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{data.warning}</p>}
          {data.items.length === 0 ? (
            <EmptyState icon={Megaphone} title={appliedSearch || status !== 'all' ? 'No campaigns match' : 'No campaigns yet'}
              description={appliedSearch || status !== 'all' ? 'Try another search or status.' : 'Campaigns you create in Luma or Meta Ads Manager will show here.'} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead className="bg-surface2/50 text-left text-[11px] font-bold uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Campaign</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Budget</th>
                    <th className="px-3 py-2 text-right">Spent</th><th className="px-3 py-2 text-right">Impressions</th><th className="px-3 py-2 text-right">Reach</th>
                    <th className="px-3 py-2 text-right">Clicks</th><th className="px-3 py-2 text-right">CTR</th><th className="px-3 py-2">Dates</th><th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.items.map((c) => {
                    const group = statusGroup(c.effectiveStatus, c.status);
                    return (
                      <tr key={c.id} className="hover:bg-surface2/40">
                        <td className="px-4 py-2.5">
                          <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => setOpenId(c.id)}>{c.name}</button>
                          <div className="text-xs text-muted">{objectiveLabel(c.objective)} · ID {c.id}</div>
                        </td>
                        <td className="px-3 py-2.5"><AdStatusBadge group={group} /></td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{budgetText(c, currency)}</td>
                        <td className="px-3 py-2.5 text-right">{formatAdMoney(c.metrics?.spend, currency)}</td>
                        <td className="px-3 py-2.5 text-right">{formatCount(c.metrics?.impressions)}</td>
                        <td className="px-3 py-2.5 text-right">{formatCount(c.metrics?.reach)}</td>
                        <td className="px-3 py-2.5 text-right">{formatCount(c.metrics?.clicks)}</td>
                        <td className="px-3 py-2.5 text-right">{formatPercent(c.metrics?.ctr)}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-xs text-muted">{c.startTime ? formatDateShort(c.startTime) : '—'} – {c.stopTime ? formatDateShort(c.stopTime) : 'ongoing'}</td>
                        <td className="px-3 py-2.5 text-right">
                          {canManage && c.status === 'ACTIVE' && (
                            <Button size="sm" variant="secondary" onClick={() => setPending({ campaign: c, target: 'PAUSED' })}><Pause className="h-3.5 w-3.5" />Pause</Button>
                          )}
                          {canManage && c.status === 'PAUSED' && (
                            <Button size="sm" variant="secondary" onClick={() => setPending({ campaign: c, target: 'ACTIVE' })}><Play className="h-3.5 w-3.5" />Turn on</Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data.truncated && <p className="border-t border-line px-4 py-2 text-xs text-muted">Showing the first 500 campaigns. Use search to find others.</p>}
        </div>
      )}

      {openId && <CampaignDetail account={account} campaignId={openId} query={query} onClose={closeDetail} />}

      <StatusDialog pending={pending} currency={currency} loading={changing} onClose={() => setPending(null)} onConfirm={(confirm) => void applyStatus(confirm)} />
    </>
  );
}

function StatusDialog({ pending, currency, loading, onClose, onConfirm }: {
  pending: { campaign: MetaAdsCampaign; target: 'PAUSED' | 'ACTIVE' } | null;
  currency: string;
  loading: boolean;
  onClose: () => void;
  onConfirm: (confirmSpend: boolean) => void;
}) {
  const [understood, setUnderstood] = useState(false);
  useEffect(() => setUnderstood(false), [pending]);
  if (!pending) return null;
  const turningOn = pending.target === 'ACTIVE';
  const c = pending.campaign;
  return (
    <Modal open onClose={onClose} title={turningOn ? 'Turn this campaign on?' : 'Pause this campaign?'}
      description={c.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button variant={turningOn ? 'primary' : 'secondary'} loading={loading} disabled={turningOn && !understood} onClick={() => onConfirm(turningOn)}>
            {turningOn ? 'Turn on and allow spending' : 'Pause campaign'}
          </Button>
        </>
      }
    >
      {turningOn ? (
        <div className="space-y-3 text-sm">
          <p>Meta will start delivering this campaign and charging the ad account's payment method. Luma does not change your Meta billing settings.</p>
          <div className="rounded-xl border border-line bg-surface2/50 p-3">
            <div className="font-semibold text-ink">Budget: {budgetText(c, currency)}</div>
            {c.dailyBudget !== null && <p className="mt-1 text-xs text-muted">Meta can spend more than the daily amount on some days and less on others. Ad sets may have their own budgets.</p>}
            {c.dailyBudget === null && c.lifetimeBudget === null && <p className="mt-1 text-xs text-muted">This campaign's budget is set on its ad sets. Check them in the campaign details or Meta Ads Manager.</p>}
          </div>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            <span>I understand this campaign will spend money from my Meta ad account. This is separate from my Luma plan and credits.</span>
          </label>
        </div>
      ) : (
        <p className="text-sm">Meta stops delivering the campaign and its ads. You can turn it on again later.</p>
      )}
    </Modal>
  );
}

function CampaignDetail({ account, campaignId, query, onClose }: { account: MetaAdAccount; campaignId: string; query: RangeQuery; onClose: () => void }) {
  const [detail, setDetail] = useState<MetaAdsCampaignDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setError('');
    fetchMetaAdsCampaign(account.id, campaignId, query.range === 'custom' && (!query.from || !query.to) ? { range: '30d' } : query)
      .then((d) => alive && setDetail(d))
      .catch((err) => alive && setError(errorMessage(err)));
    return () => { alive = false; };
  }, [account.id, campaignId, query]);

  const chart = useMemo(() => (detail?.daily ?? []).map((d) => ({ ...d, label: formatDateShort(d.date) })), [detail]);
  const currency = detail?.currency ?? account.currency;
  const m = detail?.campaign.metrics;

  return (
    <Modal open onClose={onClose} size="xl" title={detail?.campaign.name ?? 'Campaign details'}
      description={detail ? `${objectiveLabel(detail.campaign.objective)} · ID ${detail.campaign.id}` : undefined}>
      {error && <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
      {!detail && !error && <div className="h-64 animate-pulse rounded-2xl bg-surface2/60" aria-busy="true" />}
      {detail && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <AdStatusBadge group={statusGroup(detail.campaign.effectiveStatus, detail.campaign.status)} />
            <span>{budgetText(detail.campaign, currency)}</span>
            <span className="text-muted">{detail.campaign.startTime ? formatDate(detail.campaign.startTime) : 'No start date'} – {detail.campaign.stopTime ? formatDate(detail.campaign.stopTime) : 'ongoing'}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Spent', formatAdMoney(m?.spend, currency)], ['Impressions', formatCount(m?.impressions)], ['Reach', formatCount(m?.reach)], ['Clicks', formatCount(m?.clicks)],
              ['CTR', formatPercent(m?.ctr)], ['CPC', formatAdMoney(m?.cpc, currency)], ['CPM', formatAdMoney(m?.cpm, currency)], ['Leads', formatCount(m?.leads)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line p-3"><div className="text-[10.5px] font-bold uppercase tracking-wide text-muted">{label}</div><div className="mt-1 font-bold text-ink">{value}</div></div>
            ))}
          </div>
          {chart.length > 0 && (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart} margin={{ left: 4, right: 12, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v) => formatAdMoney(Number(v), currency)} />
                  <Area type="monotone" dataKey="spend" name="Spend" stroke="#6d4aff" fill="#6d4aff" fillOpacity={0.15} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <section>
            <h3 className="mb-2 text-sm font-bold text-ink">Ad sets ({detail.adSets.length})</h3>
            {detail.adSets.length === 0 ? <p className="text-sm text-muted">No ad sets.</p> : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.adSets.map((s) => (
                  <li key={s.id} className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <div><div className="font-semibold text-ink">{s.name}</div><div className="text-xs text-muted">{s.targetingSummary ?? 'Targeting not shown'} · {s.optimizationGoal ?? '—'}</div></div>
                    <div className="flex items-center gap-2"><span className="text-xs">{budgetText(s, currency)}</span><AdStatusBadge group={statusGroup(s.effectiveStatus, s.status)} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-sm font-bold text-ink">Ads ({detail.ads.length})</h3>
            {detail.ads.length === 0 ? <p className="text-sm text-muted">No ads.</p> : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.ads.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                    <div><div className="font-semibold text-ink">{a.name}</div><div className="text-xs text-muted">{a.creativeName ?? 'Creative'} · ID {a.id}</div></div>
                    <AdStatusBadge group={statusGroup(a.effectiveStatus, a.status)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}
