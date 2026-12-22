import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  DollarSign,
  RefreshCw,
  ShoppingBag,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  ShopifyError,
  ShopifyGate,
  ShopifyLoading,
  ShopifyMarketingAiPanel,
  ShopifyNotes,
  ShopifyStoreWarnings,
  useShopifyGate,
} from '@/components/shopify/ShopifyShared';
import { cn, errorMessage, formatDateShort, formatDateTime, formatNumber } from '@/lib/utils';
import {
  formatShopifyMoney,
  getShopifyAnalyticsOverview,
  startShopifySync,
  type ShopifyAnalyticsOverview,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

export function ShopifyOverview() {
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);
  const [data, setData] = useState<ShopifyAnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    if (!gate.businessId || !gate.connected) return;
    setLoading(true);
    setError('');
    try {
      setData(await getShopifyAnalyticsOverview(gate.businessId, { preset: 'last30' }));
    } catch (err) {
      setError(errorMessage(err) || 'Could not load the Shopify overview.');
    } finally {
      setLoading(false);
    }
  }, [gate.businessId, gate.connected]);

  useEffect(() => {
    void load();
  }, [load]);

  const syncNow = async () => {
    setSyncing(true);
    try {
      await startShopifySync(gate.businessId, 'incremental');
      toast('Incremental sync queued.', 'success');
      await gate.reload();
      await load();
    } catch (err) {
      toast(errorMessage(err) || 'Could not start the sync.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const currency = data?.currencyCode || gate.currency;
  const money = (value: number | null | undefined) => formatShopifyMoney(value, currency);
  const k = data?.kpis;

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={Store}
        title="Shopify Overview"
        description={`A summary of ${gate.businessName || 'your business'} store performance for the last 30 days (UTC).`}
        actions={
          gate.connected ? (
            <>
              <Button variant="secondary" onClick={() => { void gate.reload(); void load(); }} loading={gate.loading || loading}>
                {!(gate.loading || loading) && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                Refresh
              </Button>
              <Button variant="secondary" onClick={() => void syncNow()} loading={syncing}>
                {!syncing && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                Sync now
              </Button>
              <Link
                to="/shopify/analytics"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-700"
              >
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
                Sales Analytics
              </Link>
            </>
          ) : undefined
        }
      />

      <ShopifyGate gate={gate} onRetry={() => void gate.reload()}>
        <ShopifyStoreWarnings status={gate.status} />
        {loading && !data ? (
          <ShopifyLoading label="Loading store overview…" />
        ) : error && !data ? (
          <ShopifyError message={error} onRetry={() => void load()} />
        ) : data && k ? (
          <div className="space-y-5">
            {!data.dataAvailable && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3.5 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                <span>
                  No synced orders exist for this store yet. Run a sync or wait for the background worker. Figures below
                  are zero until orders are synced, not estimated.
                </span>
              </div>
            )}

            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard label="Total sales" value={money(k.totalSales)} hint="Order totals minus refunds" tone="brand" />
              <KpiCard label="Net sales" value={money(k.netSales)} hint="Gross sales minus discounts and refunds" tone="emerald" />
              <KpiCard label="Orders" value={formatNumber(k.totalOrders)} hint={`${formatNumber(k.unitsSold)} units sold`} tone="amber" />
              <KpiCard label="Average order value" value={money(k.averageOrderValue)} hint="Total sales ÷ orders" tone="violet" />
            </section>

            <section className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <MiniStat label="Gross sales" value={money(k.grossSales)} />
              <MiniStat label="Discounts" value={money(k.discounts)} />
              <MiniStat label="Refunds" value={money(k.refunds)} />
              <MiniStat label="Shipping" value={money(k.shipping)} />
              <MiniStat label="Taxes" value={money(k.taxes)} />
              <MiniStat label="Repeat customer rate" value={`${k.repeatCustomerRate.toFixed(1)}%`} />
            </section>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <section className="card p-5 sm:p-6" aria-label="Sales over time">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-bold tracking-tight text-ink">Sales over time</h2>
                    <p className="mt-0.5 text-xs text-muted">Daily total sales and net sales in {currency} (UTC days).</p>
                  </div>
                  <Link to="/shopify/analytics" className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
                    Details <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                {data.salesOverTime.length === 0 ? (
                  <EmptyState icon={TrendingUp} title="No sales in this period" description="Sales appear after orders are synced from Shopify." className="py-8" />
                ) : (
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.salesOverTime.map((p) => ({ ...p, label: formatDateShort(p.dateUtc) }))} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="shopifyTotal" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6d4aff" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#6d4aff" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="shopifyNet" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-line" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={54} />
                        <Tooltip
                          formatter={(value, name) => [money(Number(value)), name === 'totalSales' ? 'Total sales' : 'Net sales']}
                          labelFormatter={(label) => String(label)}
                          contentStyle={{ borderRadius: 12, border: '1px solid #e7e7f0', fontSize: 12 }}
                        />
                        <Area type="monotone" dataKey="totalSales" stroke="#6d4aff" strokeWidth={2} fill="url(#shopifyTotal)" />
                        <Area type="monotone" dataKey="netSales" stroke="#10b981" strokeWidth={2} fill="url(#shopifyNet)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="card p-5 sm:p-6" aria-label="Customer summary">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-bold tracking-tight text-ink">Customers</h2>
                    <p className="mt-0.5 text-xs text-muted">For the same 30-day period.</p>
                  </div>
                  <Link to="/shopify/customers" className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
                    View <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <MiniStat label="Total customers" value={formatNumber(data.customerMetrics.totalCustomers)} />
                  <MiniStat label="New customers" value={formatNumber(data.customerMetrics.newCustomers)} />
                  <MiniStat label="Repeat customers" value={formatNumber(data.customerMetrics.repeatCustomers)} />
                  <MiniStat label="Guest orders" value={formatNumber(data.customerMetrics.guestOrders)} />
                </div>
                {data.customerMetrics.note && (
                  <p className="mt-3 rounded-xl border border-line bg-surface2/50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">
                    {data.customerMetrics.note}
                  </p>
                )}
              </section>
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <section className="card p-5 sm:p-6" aria-label="Top products">
                <h2 className="text-[15px] font-bold tracking-tight text-ink">Top products</h2>
                {data.topProducts.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">No product sales in this period.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {data.topProducts.slice(0, 5).map((product) => (
                      <div key={product.title} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold text-ink">{product.title}</div>
                          <div className="text-[11px] text-muted">{product.unitsSold} units · {product.orders} orders</div>
                        </div>
                        <div className="shrink-0 text-xs font-bold text-ink">{money(product.revenue)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card p-5 sm:p-6" aria-label="Low stock">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-bold tracking-tight text-ink">Low stock</h2>
                  <Link to="/shopify/inventory" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">Inventory</Link>
                </div>
                {data.lowStockProducts.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">No tracked variants are at or below the low-stock threshold.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {data.lowStockProducts.slice(0, 5).map((row) => (
                      <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold text-ink">{row.productTitle}</div>
                          <div className="truncate text-[11px] text-muted">{row.variantTitle} · {row.locationName}</div>
                        </div>
                        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold', row.available <= 0 ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300')}>
                          {row.available} left
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card p-5 sm:p-6" aria-label="Recent orders">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-bold tracking-tight text-ink">Recent orders</h2>
                  <Link to="/shopify/orders" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">Orders</Link>
                </div>
                {data.recentOrders.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">No orders synced yet.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {data.recentOrders.slice(0, 5).map((order) => (
                      <Link key={order.id} to="/shopify/orders" className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 transition hover:border-brand-200">
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold text-ink">{order.orderNumber}</div>
                          <div className="truncate text-[11px] text-muted">{order.customerName || 'Guest'} · {formatDateTime(order.orderDateUtc)}</div>
                        </div>
                        <div className="shrink-0 text-xs font-bold text-ink">{formatShopifyMoney(order.totalPrice, order.currencyCode)}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <ShopifyNotes notes={data.notes} />

            <ShopifyMarketingAiPanel businessId={gate.businessId} />

            <p className="text-[11px] text-muted">
              Store: {data.storeName} ({data.shopDomain}) · Last synced: {data.lastSyncedAtUtc ? formatDateTime(data.lastSyncedAtUtc) : 'not yet'} ·{' '}
              <Link to="/shopify/settings" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">Shopify Settings</Link>
            </p>
          </div>
        ) : null}
      </ShopifyGate>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: 'brand' | 'emerald' | 'amber' | 'violet';
}) {
  const icons = { brand: DollarSign, emerald: TrendingUp, amber: ShoppingBag, violet: Users };
  const Icon = icons[tone];
  const tones = {
    brand: 'bg-brand-500/10 text-brand-600 dark:text-brand-300',
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
    violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
  };
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', tones[tone])}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-2.5 text-[22px] font-extrabold tracking-tight text-ink">{value}</div>
      <p className="mt-0.5 text-[11px] text-muted">{hint}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface2/40 p-3.5">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className="mt-1 text-sm font-bold text-ink">{value}</div>
    </div>
  );
}

