import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, RefreshCw, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  ShopifyError,
  ShopifyGate,
  ShopifyLoading,
  ShopifyStoreWarnings,
  useShopifyGate,
} from '@/components/shopify/ShopifyShared';
import { cn, errorMessage, formatDate, formatDateTime } from '@/lib/utils';
import {
  formatShopifyMoney,
  getShopifyCustomer,
  listShopifyCustomers,
  type ShopifyCustomerDetail,
  type ShopifyCustomerList,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

const PAGE_SIZE = 20;

const SEGMENTS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'repeat', label: 'Repeat' },
  { id: 'high_value', label: 'High value' },
  { id: 'inactive', label: 'Inactive' },
  { id: 'new', label: 'New' },
];

export function ShopifyCustomers() {
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);

  const [data, setData] = useState<ShopifyCustomerList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('all');
  const [page, setPage] = useState(1);

  const [detail, setDetail] = useState<ShopifyCustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    if (!gate.businessId || !gate.connected) return;
    setLoading(true);
    setError('');
    try {
      setData(await listShopifyCustomers(gate.businessId, { search, segment, page, pageSize: PAGE_SIZE }));
    } catch (err) {
      setError(errorMessage(err) || 'Could not load customers.');
    } finally {
      setLoading(false);
    }
  }, [gate.businessId, gate.connected, search, segment, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCustomer = async (id: string) => {
    setDetailLoading(true);
    try {
      setDetail(await getShopifyCustomer(id, gate.businessId));
    } catch (err) {
      toast(errorMessage(err) || 'Could not load the customer.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const segments = data?.segments;
  const counts: Record<string, number> = {
    all: segments?.all ?? 0,
    repeat: segments?.repeat ?? 0,
    high_value: segments?.highValue ?? 0,
    inactive: segments?.inactive ?? 0,
    new: segments?.new ?? 0,
  };
  const currency = gate.currency;
  const rows = data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={Users}
        title="Customers"
        description={`Customers synced from ${gate.status?.store?.storeName || 'your Shopify store'}. Contact fields follow Shopify protected customer data rules.`}
        actions={
          gate.connected ? (
            <Button variant="secondary" onClick={() => { void gate.reload(); void load(); }} loading={gate.loading || loading}>
              {!(gate.loading || loading) && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Refresh
            </Button>
          ) : undefined
        }
      />

      <ShopifyGate gate={gate} onRetry={() => void gate.reload()}>
        <ShopifyStoreWarnings status={gate.status} />

        {data?.contactDataNote && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-line bg-surface2/60 px-4 py-3 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{data.contactDataNote}</span>
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-2">
          {SEGMENTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setSegment(item.id); setPage(1); }}
              className={cn('chip', segment === item.id && 'chip-active')}
              aria-pressed={segment === item.id}
            >
              {item.label}
              <span className="rounded-full bg-ink/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-ink/70 dark:bg-white/10 dark:text-white/70">{counts[item.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email or phone…"
              className="input pl-9"
              aria-label="Search customers"
            />
          </div>
          {segments && (
            <span className="text-[11px] text-muted">
              High value ≥ {segments.highValueThreshold > 0 ? formatShopifyMoney(segments.highValueThreshold, currency) : 'n/a'} · Inactive = {segments.inactiveDays}+ days
            </span>
          )}
        </div>

        {loading && !data ? (
          <ShopifyLoading label="Loading customers…" />
        ) : error && !data ? (
          <ShopifyError message={error} onRetry={() => void load()} />
        ) : rows.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Users}
              title="No customers found"
              description="Customers appear after a sync, when the read_customers scope is granted and Shopify allows customer data access."
            />
          </div>
        ) : (
          <>
            {error && <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-line bg-surface2/60 text-[10.5px] uppercase tracking-[0.08em] text-muted">
                    <tr>
                      <th className="px-4 py-3 font-bold">Customer</th>
                      <th className="px-4 py-3 font-bold">Orders</th>
                      <th className="px-4 py-3 font-bold">Total spent</th>
                      <th className="px-4 py-3 font-bold">Last order</th>
                      <th className="px-4 py-3 font-bold">Segments</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((customer) => (
                      <tr
                        key={customer.id}
                        onClick={() => void openCustomer(customer.id)}
                        className="cursor-pointer align-middle transition hover:bg-ink/[0.025]"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{customer.displayName || 'Unnamed customer'}</div>
                          <div className="text-[11px] text-muted">{customer.email || 'Email not available'}{customer.phone ? ` · ${customer.phone}` : ''}</div>
                        </td>
                        <td className="px-4 py-3 font-bold text-ink">{customer.numberOfOrders}</td>
                        <td className="px-4 py-3 font-semibold text-ink">{formatShopifyMoney(customer.totalSpent, customer.currencyCode || currency)}</td>
                        <td className="px-4 py-3 text-muted">{customer.lastOrderAtUtc ? formatDate(customer.lastOrderAtUtc) : '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {customer.isRepeatCustomer && <Tag label="Repeat" tone="brand" />}
                            {customer.isHighValue && <Tag label="High value" tone="emerald" />}
                            {customer.isInactive && <Tag label="Inactive" tone="amber" />}
                            {customer.isNew && <Tag label="New" tone="violet" />}
                            {!customer.isRepeatCustomer && !customer.isHighValue && !customer.isInactive && !customer.isNew && (
                              <span className="text-[11px] text-muted">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">Showing {rows.length} of {data?.totalCount ?? 0} customers</span>
              {(data?.totalPages ?? 0) > 1 && (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />Previous
                  </Button>
                  <span className="text-xs font-semibold text-ink">Page {page} of {data?.totalPages}</span>
                  <Button size="sm" variant="secondary" disabled={page >= (data?.totalPages ?? 1)} onClick={() => setPage((p) => p + 1)}>
                    Next<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </ShopifyGate>

      <Modal
        open={Boolean(detail) || detailLoading}
        onClose={() => !detailLoading && setDetail(null)}
        size="lg"
        title={detail?.customer.displayName || 'Customer'}
        description={detail ? `${detail.customer.email || 'Email not available'}${detail.customer.phone ? ` · ${detail.customer.phone}` : ''}` : undefined}
        footer={<Button variant="secondary" onClick={() => setDetail(null)} disabled={detailLoading}>Close</Button>}
      >
        {detailLoading && !detail ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />Loading customer…
          </div>
        ) : detail ? (
          <div className="space-y-5">
            {detail.contactDataNote && (
              <p className="rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">{detail.contactDataNote}</p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="Orders" value={String(detail.customer.numberOfOrders)} />
              <Metric label="Total spent" value={formatShopifyMoney(detail.customer.totalSpent, detail.customer.currencyCode || currency)} />
              <Metric label="State" value={detail.customer.state || '—'} />
              <Metric label="Customer since" value={detail.customer.createdAtUtc ? formatDate(detail.customer.createdAtUtc) : '—'} />
            </div>
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Recent orders</h3>
              {detail.recentOrders.length === 0 ? (
                <p className="mt-2 text-xs text-muted">No synced orders for this customer.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {detail.recentOrders.map((order) => (
                    <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-xs">
                      <div>
                        <div className="font-bold text-ink">{order.orderNumber}</div>
                        <div className="text-[11px] text-muted">{formatDateTime(order.orderDateUtc)} · {order.displayFinancialStatus} · {order.displayFulfillmentStatus}</div>
                      </div>
                      <div className="text-right font-bold text-ink">{formatShopifyMoney(order.totalPrice, order.currencyCode || currency)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function Tag({ label, tone }: { label: string; tone: 'brand' | 'emerald' | 'amber' | 'violet' }) {
  const tones = {
    brand: 'bg-brand-500/10 text-brand-700 dark:text-brand-200',
    emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  };
  return <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', tones[tone])}>{label}</span>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface2/50 p-3">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">{label}</div>
      <div className="mt-1 truncate text-sm font-bold text-ink">{value}</div>
    </div>
  );
}
