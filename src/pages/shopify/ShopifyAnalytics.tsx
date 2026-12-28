import { useCallback, useEffect, useState } from 'react';
import {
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
import { BarChart3, CalendarRange, TrendingDown, TrendingUp } from 'lucide-react';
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
import { cn, errorMessage, formatDateShort, formatNumber } from '@/lib/utils';
import {
  formatShopifyMoney,
  getShopifyCustomerAnalytics,
  getShopifyProductAnalytics,
  getShopifySalesAnalytics,
  type AnalyticsRangeParams,
  type ShopifyCustomerAnalytics,
  type ShopifyProductAnalytics,
  type ShopifySalesAnalytics,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

const PRESETS: Array<{ id: string; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'custom', label: 'Custom' },
];

export function ShopifyAnalytics() {
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);

  const [preset, setPreset] = useState('last30');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rangeError, setRangeError] = useState('');

  const [sales, setSales] = useState<ShopifySalesAnalytics | null>(null);
  const [products, setProducts] = useState<ShopifyProductAnalytics | null>(null);
  const [customers, setCustomers] = useState<ShopifyCustomerAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const buildParams = useCallback((): AnalyticsRangeParams | null => {
    if (preset !== 'custom') return { preset };
    if (!from || !to) {
      setRangeError('Choose a start date and an end date for the custom range.');
      return null;
    }
    if (to < from) {
      setRangeError('The end date must be on or after the start date.');
      return null;
    }
    setRangeError('');
    return { preset: 'custom', from, to };
  }, [preset, from, to]);

  const load = useCallback(async () => {
    if (!gate.businessId || !gate.connected) return;
    const params = buildParams();
    if (!params) {
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [salesRes, productsRes, customersRes] = await Promise.all([
        getShopifySalesAnalytics(gate.businessId, params),
        getShopifyProductAnalytics(gate.businessId, params),
        getShopifyCustomerAnalytics(gate.businessId, params),
      ]);
      setSales(salesRes);
      setProducts(productsRes);
      setCustomers(customersRes);
    } catch (err) {
      const message = errorMessage(err) || 'Could not load analytics.';
      setError(message);
      if (preset === 'custom' && message.toLowerCase().includes('custom')) toast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [gate.businessId, gate.connected, buildParams, preset, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const currency = sales?.currencyCode || gate.currency;
  const money = (value: number | null | undefined) => formatShopifyMoney(value, currency);
  const k = sales?.kpis;
  const notes = Array.from(new Set([...(sales?.notes ?? []), ...(products?.notes ?? []), ...(customers?.notes ?? [])]));

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={BarChart3}
        title="Sales Analytics"
        description={`Sales, product and customer analytics for ${gate.status?.store?.storeName || 'your store'}. Dates and daily buckets use UTC.`}
      />

      <ShopifyGate gate={gate} onRetry={() => void gate.reload()}>
        <ShopifyStoreWarnings status={gate.status} />

        {/* Range selector */}
        <div className="card mb-5 flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarRange className="h-4 w-4 text-muted" aria-hidden="true" />
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { setPreset(item.id); setRangeError(''); }}
                className={cn('chip', preset === item.id && 'chip-active')}
                aria-pressed={preset === item.id}
              >
                {item.label}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div>
                <label htmlFor="analytics-from" className="label">Start date (UTC)</label>
                <input id="analytics-from" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setRangeError(''); }} className="input" />
              </div>
              <div>
                <label htmlFor="analytics-to" className="label">End date (UTC)</label>
                <input id="analytics-to" type="date" value={to} onChange={(event) => { setTo(event.target.value); setRangeError(''); }} className="input" />
              </div>
              <Button variant="secondary" onClick={() => void load()} loading={loading}>Apply range</Button>
              {(rangeError || error) && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{rangeError || error}</p>}
            </div>
          )}
          {sales && (
            <p className="text-[11px] text-muted">
              Showing {formatDateShort(sales.fromUtc)} – {formatDateShort(sales.toUtc)} (UTC) · {currency}
            </p>
          )}
        </div>

        {loading && !sales ? (
          <ShopifyLoading label="Calculating analytics from synced orders…" />
        ) : error && !sales ? (
          <ShopifyError message={error} onRetry={() => void load()} />
        ) : !sales || !k ? (
          <div className="card">
            <EmptyState icon={BarChart3} title="Choose a date range" description="Pick a preset or apply a custom date range to see sales analytics." />
          </div>
        ) : (
          <div className="space-y-5">
            {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}

            {/* KPI grid */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label="Total sales" value={money(k.totalSales)} hint="Order totals minus refunds (includes shipping and tax)" />
              <Kpi label="Net sales" value={money(k.netSales)} hint="Gross sales minus discounts minus refunds" />
              <Kpi label="Gross sales" value={money(k.grossSales)} hint="Line-item prices before discounts and refunds" />
              <Kpi label="Average order value" value={money(k.averageOrderValue)} hint="Total sales ÷ total orders" />
              <Kpi label="Discounts" value={money(k.discounts)} hint="Discount amounts on included orders" />
              <Kpi label="Refunds" value={money(k.refunds)} hint="Refunds dated inside the period" />
              <Kpi label="Shipping" value={money(k.shipping)} hint="Shipping charged on included orders" />
              <Kpi label="Taxes" value={money(k.taxes)} hint="Tax charged on included orders" />
            </section>

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Mini label="Orders" value={formatNumber(k.totalOrders)} />
              <Mini label="Units sold" value={formatNumber(k.unitsSold)} />
              <Mini label="Cancelled orders" value={formatNumber(k.cancelledOrders)} />
              <Mini label="Customers" value={formatNumber(k.totalCustomers)} />
              <Mini label="Repeat rate" value={`${k.repeatCustomerRate.toFixed(1)}%`} />
              <Mini label="Returns" value={k.returns === null ? 'Not tracked' : money(k.returns)} />
            </section>

            {/* Sales over time */}
            <section className="card p-5 sm:p-6">
              <h2 className="text-[15px] font-bold tracking-tight text-ink">Sales over time</h2>
              <p className="mt-0.5 text-xs text-muted">Total sales and net sales per UTC day.</p>
              {sales.salesOverTime.length === 0 ? (
                <EmptyState icon={TrendingUp} title="No sales in this range" description="No non-cancelled, non-test orders fall inside this period." className="py-8" />
              ) : (
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={sales.salesOverTime.map((p) => ({ ...p, label: formatDateShort(p.dateUtc) }))} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-line" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
                      <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={54} />
                      <Tooltip
                        formatter={(value, name) => [money(Number(value)), name === 'totalSales' ? 'Total sales' : 'Net sales']}
                        contentStyle={{ borderRadius: 12, border: '1px solid #e7e7f0', fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="totalSales" name="Total sales" stroke="#6d4aff" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="netSales" name="Net sales" stroke="#10b981" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section className="card p-5 sm:p-6">
                <h2 className="text-[15px] font-bold tracking-tight text-ink">Sales by day of week</h2>
                <p className="mt-0.5 text-xs text-muted">Total sales for each UTC weekday in the range.</p>
                {sales.salesByDayOfWeek.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">No sales in this range.</p>
                ) : (
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={sales.salesByDayOfWeek} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-line" vertical={false} />
                        <XAxis dataKey="day" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={54} />
                        <Tooltip formatter={(value) => [money(Number(value)), 'Total sales']} contentStyle={{ borderRadius: 12, border: '1px solid #e7e7f0', fontSize: 12 }} />
                        <Bar dataKey="totalSales" fill="#6d4aff" radius={[6, 6, 0, 0]} maxBarSize={44} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="card p-5 sm:p-6">
                <h2 className="text-[15px] font-bold tracking-tight text-ink">Refund trend</h2>
                <p className="mt-0.5 text-xs text-muted">Refunds counted on the day the refund was created (UTC).</p>
                {sales.refundTrend.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">No refunds in this range.</p>
                ) : (
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={sales.refundTrend.map((p) => ({ ...p, label: formatDateShort(p.dateUtc) }))} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-line" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={20} />
                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={54} />
                        <Tooltip formatter={(value) => [money(Number(value)), 'Refunded']} contentStyle={{ borderRadius: 12, border: '1px solid #e7e7f0', fontSize: 12 }} />
                        <Bar dataKey="amount" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </div>

            {/* Product analytics */}
            {products && (
              <section className="card p-5 sm:p-6">
                <h2 className="text-[15px] font-bold tracking-tight text-ink">Product performance</h2>
                <p className="mt-0.5 text-xs text-muted">Revenue is the line-item discounted total before refunds, for units sold in the range.</p>
                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <PerformanceTable title="Top products" rows={products.topProducts} money={money} empty="No product sales in this range." />
                  <PerformanceTable title="Slow movers" rows={products.slowMovers} money={money} empty="No active products with zero sales in this range." />
                  <PerformanceTable
                    title="Declining products"
                    rows={products.decliningProducts}
                    money={money}
                    empty="No products declined by 20% or more versus the previous period."
                    footer="Showing products with revenue below 80% of the previous equal-length period."
                  />
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Top categories</h3>
                    {products.categories.length === 0 ? (
                      <p className="mt-3 text-xs text-muted">No category sales in this range.</p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {products.categories.slice(0, 8).map((category) => (
                          <div key={category.category} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-xs">
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-ink">{category.category}</div>
                              <div className="text-[11px] text-muted">{category.unitsSold} units · {category.orders} orders</div>
                            </div>
                            <div className="shrink-0 font-bold text-ink">{money(category.revenue)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Customer analytics */}
            {customers && (
              <section className="card p-5 sm:p-6">
                <h2 className="text-[15px] font-bold tracking-tight text-ink">Customer analytics</h2>
                <p className="mt-0.5 text-xs text-muted">New customers are counted by their first synced order inside the range.</p>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                  <Mini label="New customers" value={formatNumber(customers.metrics.newCustomers)} />
                  <Mini label="Repeat customers" value={formatNumber(customers.metrics.repeatCustomers)} />
                  <Mini label="Repeat rate" value={`${customers.metrics.repeatCustomerRate.toFixed(1)}%`} />
                  <Mini label="Orders from known customers" value={formatNumber(customers.metrics.ordersFromKnownCustomers)} />
                  <Mini label="Guest orders" value={formatNumber(customers.metrics.guestOrders)} />
                  <Mini label="Total customers" value={formatNumber(customers.metrics.totalCustomers)} />
                </div>
                {customers.metrics.note && (
                  <p className="mt-3 rounded-xl border border-line bg-surface2/50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">{customers.metrics.note}</p>
                )}

                <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">New vs repeat customers</h3>
                    {customers.newVsRepeatOverTime.length === 0 ? (
                      <p className="mt-3 text-xs text-muted">No customer orders in this range.</p>
                    ) : (
                      <div className="mt-3 h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={customers.newVsRepeatOverTime.map((p) => ({ ...p, label: formatDateShort(p.dateUtc) }))} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-line" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={20} />
                            <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={34} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e7e7f0', fontSize: 12 }} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Bar dataKey="newCustomers" name="New" stackId="a" fill="#6d4aff" />
                            <Bar dataKey="repeatCustomers" name="Repeat" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Customer segments (all synced customers)</h3>
                    {customers.segments.length === 0 ? (
                      <p className="mt-3 text-xs text-muted">No customers synced yet.</p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {customers.segments.map((segment) => (
                          <div key={segment.segment} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-xs">
                            <div>
                              <div className="font-semibold text-ink">{segment.segment}</div>
                              <div className="text-[11px] text-muted">{segment.customers} customers</div>
                            </div>
                            <div className="font-bold text-ink">{money(segment.totalSpent)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            <ShopifyNotes notes={notes} />

            <ShopifyMarketingAiPanel businessId={gate.businessId} />
          </div>
        )}
      </ShopifyGate>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className="mt-1.5 text-[21px] font-extrabold tracking-tight text-ink">{value}</div>
      <p className="mt-0.5 text-[11px] leading-snug text-muted">{hint}</p>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface2/40 p-3.5">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className="mt-1 text-sm font-bold text-ink">{value}</div>
    </div>
  );
}

function PerformanceTable({
  title,
  rows,
  money,
  empty,
  footer,
}: {
  title: string;
  rows: ShopifyProductAnalytics['topProducts'];
  money: (value: number | null | undefined) => string;
  empty: string;
  footer?: string;
}) {
  const Icon = title === 'Declining products' ? TrendingDown : TrendingUp;
  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-xs text-muted">{empty}</p>
      ) : (
        <div className="mt-2 overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[380px] text-left text-xs">
            <thead className="bg-surface2/60 text-[10px] uppercase tracking-[0.08em] text-muted">
              <tr>
                <th className="px-3 py-2 font-bold">Product</th>
                <th className="px-3 py-2 text-right font-bold">Units</th>
                <th className="px-3 py-2 text-right font-bold">Revenue</th>
                <th className="px-3 py-2 text-right font-bold">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.slice(0, 8).map((product) => (
                <tr key={`${product.productShopifyId ?? product.title}-${product.sku ?? ''}`}>
                  <td className="max-w-[200px] px-3 py-2">
                    <div className="truncate font-semibold text-ink">{product.title}</div>
                    <div className="truncate text-[10.5px] text-muted">{product.category || product.sku || '—'}</div>
                  </td>
                  <td className="px-3 py-2 text-right text-ink">{product.unitsSold}</td>
                  <td className="px-3 py-2 text-right font-semibold text-ink">{money(product.revenue)}</td>
                  <td className={cn('px-3 py-2 text-right', product.currentInventory !== null && product.currentInventory <= 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted')}>
                    {product.currentInventory === null ? '—' : product.currentInventory}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer && <p className="mt-1.5 text-[10.5px] text-muted">{footer}</p>}
    </div>
  );
}
