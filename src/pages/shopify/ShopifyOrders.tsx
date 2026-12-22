import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Toggle } from '@/components/ui/Toggle';
import {
  ShopifyError,
  ShopifyGate,
  ShopifyLoading,
  ShopifyStoreWarnings,
  useShopifyGate,
} from '@/components/shopify/ShopifyShared';
import { cn, errorMessage, formatDateTime } from '@/lib/utils';
import {
  cancelShopifyOrder,
  formatShopifyMoney,
  fulfillShopifyOrder,
  getShopifyOrder,
  listShopifyOrders,
  refundShopifyOrder,
  type ShopifyOrderActionResponse,
  type ShopifyOrderDetail,
  type ShopifyOrderList,
  type ShopifyOrderSummary,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

const PAGE_SIZE = 20;

type ActionMode = 'cancel' | 'refund' | 'fulfill' | null;

function statusTone(status: string): string {
  const s = status.toUpperCase();
  if (s.includes('PAID') || s.includes('FULFILLED')) return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  if (s.includes('REFUNDED') || s.includes('VOIDED')) return 'bg-rose-500/10 text-rose-700 dark:text-rose-300';
  if (s.includes('PENDING') || s.includes('PARTIAL') || s.includes('UNFULFILLED') || s.includes('AUTHORIZED')) {
    return 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'bg-ink/[0.06] text-muted';
}

export function ShopifyOrders() {
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);

  const [data, setData] = useState<ShopifyOrderList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [fulfillmentStatus, setFulfillmentStatus] = useState('all');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<ShopifyOrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [action, setAction] = useState<ActionMode>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [outcome, setOutcome] = useState<ShopifyOrderActionResponse | null>(null);

  // Cancel form
  const [cancelReason, setCancelReason] = useState('customer');
  const [cancelRestock, setCancelRestock] = useState(true);
  const [cancelNotify, setCancelNotify] = useState(true);
  const [cancelRefund, setCancelRefund] = useState(false);
  const [cancelNote, setCancelNote] = useState('');

  // Refund form
  const [refundItems, setRefundItems] = useState<Record<string, number>>({});
  const [refundNote, setRefundNote] = useState('');
  const [refundNotify, setRefundNotify] = useState(true);

  // Fulfill form
  const [trackingCompany, setTrackingCompany] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [fulfillNotify, setFulfillNotify] = useState(true);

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
      setData(
        await listShopifyOrders(gate.businessId, {
          search,
          from: from || undefined,
          to: to || undefined,
          paymentStatus,
          fulfillmentStatus,
          page,
          pageSize: PAGE_SIZE,
        }),
      );
    } catch (err) {
      setError(errorMessage(err) || 'Could not load orders.');
    } finally {
      setLoading(false);
    }
  }, [gate.businessId, gate.connected, search, from, to, paymentStatus, fulfillmentStatus, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const resetAction = () => {
    setAction(null);
    setActionError('');
    setOutcome(null);
  };

  const openOrder = async (order: ShopifyOrderSummary) => {
    setSelected(null);
    setDetailLoading(true);
    resetAction();
    try {
      setSelected(await getShopifyOrder(order.id, gate.businessId));
    } catch (err) {
      toast(errorMessage(err) || 'Could not load the order.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshOrder = async (id: string) => {
    try {
      setSelected(await getShopifyOrder(id, gate.businessId));
      await load();
    } catch {
      // The action result already shows what happened.
    }
  };

  const startAction = (mode: ActionMode) => {
    setAction(mode);
    setActionError('');
    setOutcome(null);
    if (mode === 'refund' && selected) {
      const next: Record<string, number> = {};
      for (const item of selected.items) next[item.id] = 0;
      setRefundItems(next);
      setRefundNote('');
      setRefundNotify(true);
    }
    if (mode === 'fulfill') {
      setTrackingCompany('');
      setTrackingNumber('');
      setTrackingUrl('');
      setFulfillNotify(true);
    }
    if (mode === 'cancel') {
      setCancelReason('customer');
      setCancelRestock(true);
      setCancelNotify(true);
      setCancelRefund(false);
      setCancelNote('');
    }
  };

  const closeModal = () => {
    if (actionBusy) return;
    setSelected(null);
    resetAction();
  };

  const runAction = async () => {
    if (!selected) return;
    setActionError('');
    setActionBusy(true);
    try {
      let res: ShopifyOrderActionResponse;
      if (action === 'cancel') {
        res = await cancelShopifyOrder(selected.id, {
          businessId: gate.businessId,
          reason: cancelReason,
          restock: cancelRestock,
          notifyCustomer: cancelNotify,
          refund: cancelRefund,
          staffNote: cancelNote.trim() || undefined,
        });
      } else if (action === 'refund') {
        const items = Object.entries(refundItems)
          .filter(([, qty]) => qty > 0)
          .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
        if (items.length === 0) {
          setActionError('Choose at least one item and quantity to refund.');
          setActionBusy(false);
          return;
        }
        res = await refundShopifyOrder(selected.id, {
          businessId: gate.businessId,
          items,
          note: refundNote.trim() || undefined,
          notifyCustomer: refundNotify,
        });
      } else if (action === 'fulfill') {
        res = await fulfillShopifyOrder(selected.id, {
          businessId: gate.businessId,
          trackingCompany: trackingCompany.trim() || undefined,
          trackingNumber: trackingNumber.trim() || undefined,
          trackingUrl: trackingUrl.trim() || undefined,
          notifyCustomer: fulfillNotify,
        });
      } else {
        setActionBusy(false);
        return;
      }
      setOutcome(res);
      setSelected(res.order);
      toast(res.message, res.confirmed ? 'success' : 'info');
      setAction(null);
      await load();
    } catch (err) {
      const message = errorMessage(err) || 'Shopify did not accept this order action.';
      setActionError(message);
      toast(message, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const currency = selected?.currencyCode || gate.currency;
  const money = (value: number | null | undefined) => formatShopifyMoney(value, currency);
  const rows = data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={ShoppingBag}
        title="Orders"
        description={`Orders synced from ${gate.status?.store?.storeName || 'your Shopify store'}. Cancel, refund and fulfillment actions are sent to Shopify and confirmed before success is shown.`}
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

        <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search order number or customer…"
              className="input pl-9"
              aria-label="Search orders"
            />
          </div>
          <select value={paymentStatus} onChange={(event) => { setPaymentStatus(event.target.value); setPage(1); }} className="input cursor-pointer" aria-label="Filter by payment status">
            <option value="all">All payment statuses</option>
            {(data?.financialStatuses ?? []).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select value={fulfillmentStatus} onChange={(event) => { setFulfillmentStatus(event.target.value); setPage(1); }} className="input cursor-pointer" aria-label="Filter by fulfillment status">
            <option value="all">All fulfillment statuses</option>
            {(data?.fulfillmentStatuses ?? []).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <div>
            <label htmlFor="orders-from" className="sr-only">From date</label>
            <input id="orders-from" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} className="input" title="From date (UTC)" />
          </div>
          <div>
            <label htmlFor="orders-to" className="sr-only">To date</label>
            <input id="orders-to" type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} className="input" title="To date (UTC)" />
          </div>
        </div>

        {loading && !data ? (
          <ShopifyLoading label="Loading orders…" />
        ) : error && !data ? (
          <ShopifyError message={error} onRetry={() => void load()} />
        ) : rows.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={ShoppingBag}
              title="No orders found"
              description="Orders appear after a store sync or when Shopify sends an order webhook. Adjust the filters to see more."
            />
          </div>
        ) : (
          <>
            {error && <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-line bg-surface2/60 text-[10.5px] uppercase tracking-[0.08em] text-muted">
                    <tr>
                      <th className="px-4 py-3 font-bold">Order</th>
                      <th className="px-4 py-3 font-bold">Date</th>
                      <th className="px-4 py-3 font-bold">Customer</th>
                      <th className="px-4 py-3 font-bold">Total</th>
                      <th className="px-4 py-3 font-bold">Payment</th>
                      <th className="px-4 py-3 font-bold">Fulfillment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((order) => (
                      <tr key={order.id} onClick={() => void openOrder(order)} className="cursor-pointer align-middle transition hover:bg-ink/[0.025]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-ink">{order.orderNumber}</div>
                          <div className="text-[11px] text-muted">{order.totalQuantity} item{order.totalQuantity === 1 ? '' : 's'}</div>
                        </td>
                        <td className="px-4 py-3 text-muted">{formatDateTime(order.orderDateUtc)}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{order.customerName || 'Guest'}</div>
                          {order.customerEmail && <div className="text-[11px] text-muted">{order.customerEmail}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-ink">{formatShopifyMoney(order.totalPrice, order.currencyCode || currency)}</div>
                          {order.totalRefunded > 0 && <div className="text-[11px] text-rose-600 dark:text-rose-400">−{formatShopifyMoney(order.totalRefunded, order.currencyCode || currency)} refunded</div>}
                        </td>
                        <td className="px-4 py-3"><StatusPill status={order.displayFinancialStatus} /></td>
                        <td className="px-4 py-3"><StatusPill status={order.displayFulfillmentStatus} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">Showing {rows.length} of {data?.totalCount ?? 0} orders</span>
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
        open={Boolean(selected) || detailLoading}
        onClose={closeModal}
        size="xl"
        title={selected ? `Order ${selected.orderNumber}` : 'Order'}
        description={selected ? `${formatDateTime(selected.orderDateUtc)} · ${selected.displayFinancialStatus} · ${selected.displayFulfillmentStatus}${selected.testOrder ? ' · Test order' : ''}` : undefined}
        footer={
          selected ? (
            action ? (
              <>
                <Button variant="secondary" onClick={() => setAction(null)} disabled={actionBusy}>Back</Button>
                <Button onClick={() => void runAction()} loading={actionBusy}>
                  {action === 'cancel' && (actionBusy ? 'Cancelling on Shopify…' : 'Confirm cancel')}
                  {action === 'refund' && (actionBusy ? 'Refunding on Shopify…' : 'Confirm refund')}
                  {action === 'fulfill' && (actionBusy ? 'Creating fulfillment…' : 'Confirm fulfillment')}
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={closeModal}>Close</Button>
                {selected.canCancel && (
                  <Button variant="ghost" onClick={() => startAction('cancel')} disabled={selected.cancelledAtUtc !== null}>
                    <Ban className="h-4 w-4" aria-hidden="true" />Cancel order
                  </Button>
                )}
                {selected.canRefund && (
                  <Button variant="secondary" onClick={() => startAction('refund')}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />Refund
                  </Button>
                )}
                {selected.canFulfill && (
                  <Button onClick={() => startAction('fulfill')}>
                    <PackageCheck className="h-4 w-4" aria-hidden="true" />Fulfill
                  </Button>
                )}
              </>
            )
          ) : undefined
        }
      >
        {detailLoading && !selected ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />Loading order…
          </div>
        ) : selected ? (
          <div className="space-y-5">
            {outcome && (
              <div className={cn(
                'flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[13px] leading-relaxed',
                outcome.confirmed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100',
              )}
              >
                {outcome.confirmed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{outcome.message}</span>
              </div>
            )}

            {action === 'cancel' && (
              <section className="rounded-2xl border border-line bg-surface2/40 p-4">
                <h3 className="text-[13px] font-bold text-ink">Cancel this order on Shopify</h3>
                <p className="mt-1 text-xs text-muted">Shopify processes cancellation asynchronously. Luma checks the order again and reports whether the cancel is confirmed.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cancel-reason" className="label">Reason</label>
                    <select id="cancel-reason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className="input cursor-pointer">
                      <option value="customer">Customer changed their mind</option>
                      <option value="fraud">Fraud or risk</option>
                      <option value="inventory">Inventory unavailable</option>
                      <option value="declined">Payment declined</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cancel-note" className="label">Staff note (optional)</label>
                    <input id="cancel-note" value={cancelNote} onChange={(event) => setCancelNote(event.target.value)} maxLength={255} className="input" />
                  </div>
                </div>
                <div className="mt-4 space-y-2.5">
                  <ToggleRow label="Restock inventory" hint="Return items to available stock." checked={cancelRestock} onChange={setCancelRestock} />
                  <ToggleRow label="Notify customer" hint="Shopify sends the cancellation email." checked={cancelNotify} onChange={setCancelNotify} />
                  <ToggleRow label="Refund to original payment method" hint="Uses Shopify's refund flow for the remaining balance." checked={cancelRefund} onChange={setCancelRefund} />
                </div>
              </section>
            )}

            {action === 'refund' && (
              <section className="rounded-2xl border border-line bg-surface2/40 p-4">
                <h3 className="text-[13px] font-bold text-ink">Refund items on Shopify</h3>
                <p className="mt-1 text-xs text-muted">Refunds go to the original payment method. Restocking is not requested by Luma.</p>
                <div className="mt-3 space-y-2">
                  {selected.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-ink">{item.title}</div>
                        <div className="text-[11px] text-muted">{money(item.discountedTotal / Math.max(1, item.quantity))} each · refunded {item.refundedQuantity} of {item.quantity}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <label htmlFor={`refund-${item.id}`} className="text-[11px] font-semibold text-muted">Qty</label>
                        <input
                          id={`refund-${item.id}`}
                          type="number"
                          min={0}
                          max={item.refundableQuantity}
                          step={1}
                          disabled={item.refundableQuantity <= 0}
                          value={refundItems[item.id] ?? 0}
                          onChange={(event) => {
                            const raw = Number(event.target.value);
                            const next = Math.max(0, Math.min(item.refundableQuantity, Number.isFinite(raw) ? Math.floor(raw) : 0));
                            setRefundItems((prev) => ({ ...prev, [item.id]: next }));
                          }}
                          className="input h-9 w-20 px-2 py-1 text-xs"
                        />
                        <span className="text-[11px] text-muted">of {item.refundableQuantity}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3">
                  <label htmlFor="refund-note" className="label">Refund note (optional)</label>
                  <input id="refund-note" value={refundNote} onChange={(event) => setRefundNote(event.target.value)} className="input" />
                </div>
                <div className="mt-3">
                  <ToggleRow label="Notify customer" hint="Shopify sends the refund email." checked={refundNotify} onChange={setRefundNotify} />
                </div>
              </section>
            )}

            {action === 'fulfill' && (
              <section className="rounded-2xl border border-line bg-surface2/40 p-4">
                <h3 className="text-[13px] font-bold text-ink">Fulfill order on Shopify</h3>
                <p className="mt-1 text-xs text-muted">Luma creates a fulfillment for the open or in-progress fulfillment orders. Tracking details are optional.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="fulfill-company" className="label">Tracking company</label>
                    <input id="fulfill-company" value={trackingCompany} onChange={(event) => setTrackingCompany(event.target.value)} className="input" placeholder="e.g. Delhivery" />
                  </div>
                  <div>
                    <label htmlFor="fulfill-number" className="label">Tracking number</label>
                    <input id="fulfill-number" value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} className="input" />
                  </div>
                  <div>
                    <label htmlFor="fulfill-url" className="label">Tracking URL</label>
                    <input id="fulfill-url" value={trackingUrl} onChange={(event) => setTrackingUrl(event.target.value)} className="input" placeholder="https://…" />
                  </div>
                </div>
                <div className="mt-3">
                  <ToggleRow label="Notify customer" hint="Shopify sends the shipping confirmation." checked={fulfillNotify} onChange={setFulfillNotify} />
                </div>
              </section>
            )}

            {actionError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
            )}

            {!action && (
              <>
                {/* Totals */}
                <div className="grid gap-3 sm:grid-cols-4">
                  <OrderMetric label="Total" value={money(selected.totalPrice)} />
                  <OrderMetric label="Subtotal" value={money(selected.subtotalPrice)} />
                  <OrderMetric label="Discounts" value={money(selected.totalDiscount)} />
                  <OrderMetric label="Refunded" value={money(selected.totalRefunded)} tone={selected.totalRefunded > 0 ? 'rose' : undefined} />
                  <OrderMetric label="Shipping" value={money(selected.totalShipping)} />
                  <OrderMetric label="Taxes" value={money(selected.totalTax)} />
                  <OrderMetric label="Current total" value={money(selected.currentTotalPrice)} />
                  <OrderMetric label="Items" value={String(selected.items.reduce((sum, item) => sum + item.quantity, 0))} />
                </div>

                {/* Customer and addresses */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-line p-4 text-xs">
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Customer</div>
                    <div className="mt-1.5 font-bold text-ink">{selected.customerName || 'Guest checkout'}</div>
                    {selected.customerEmail && <div className="mt-0.5 text-muted">{selected.customerEmail}</div>}
                    {selected.customerPhone && <div className="mt-0.5 text-muted">{selected.customerPhone}</div>}
                    {selected.note && <div className="mt-2 rounded-lg bg-surface2/60 p-2.5 text-muted">Note: {selected.note}</div>}
                  </div>
                  <div className="rounded-2xl border border-line p-4 text-xs">
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Shipping address</div>
                    {selected.shippingAddress ? (
                      <address className="mt-1.5 not-italic leading-relaxed text-muted">
                        {selected.shippingAddress.name && <div className="font-semibold text-ink">{selected.shippingAddress.name}</div>}
                        {selected.shippingAddress.company && <div>{selected.shippingAddress.company}</div>}
                        <div>{[selected.shippingAddress.address1, selected.shippingAddress.address2].filter(Boolean).join(', ')}</div>
                        <div>{[selected.shippingAddress.city, selected.shippingAddress.province, selected.shippingAddress.zip].filter(Boolean).join(', ')}</div>
                        <div>{[selected.shippingAddress.country, selected.shippingAddress.phone].filter(Boolean).join(' · ')}</div>
                      </address>
                    ) : (
                      <p className="mt-1.5 text-muted">No shipping address on this order.</p>
                    )}
                  </div>
                </div>

                {/* Items */}
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Items</h3>
                  <div className="mt-2 space-y-2">
                    {selected.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-xs">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-line object-cover" loading="lazy" />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface2 text-muted"><ShoppingBag className="h-4 w-4" aria-hidden="true" /></span>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">{item.title}</div>
                            <div className="text-[11px] text-muted">
                              {item.variantTitle || 'Default'} {item.sku ? `· ${item.sku}` : ''} · {item.quantity} × {money(item.discountedTotal / Math.max(1, item.quantity))}
                              {item.refundedQuantity > 0 ? ` · ${item.refundedQuantity} refunded` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 font-bold text-ink">{money(item.discountedTotal)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Fulfillments */}
                {selected.fulfillments.length > 0 && (
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Fulfillments</h3>
                    <div className="mt-2 space-y-2">
                      {selected.fulfillments.map((f) => (
                        <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2.5 text-xs">
                          <div>
                            <div className="font-semibold text-ink">{f.status}</div>
                            <div className="text-[11px] text-muted">
                              {[f.trackingCompany, f.trackingNumber].filter(Boolean).join(' · ') || 'No tracking details'}
                              {f.createdAtUtc ? ` · ${formatDateTime(f.createdAtUtc)}` : ''}
                            </div>
                          </div>
                          {f.trackingUrl && (
                            <a href={f.trackingUrl} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-brand-600 hover:underline dark:text-brand-300">Track</a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Refunds */}
                {selected.refunds.length > 0 && (
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Refunds</h3>
                    <div className="mt-2 space-y-2">
                      {selected.refunds.map((refund) => (
                        <div key={refund.id} className="rounded-xl border border-line px-3.5 py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-ink">{formatDateTime(refund.createdAtUtc)}</span>
                            <span className="font-bold text-rose-600 dark:text-rose-400">−{money(refund.totalRefunded)}</span>
                          </div>
                          {refund.items.length > 0 && (
                            <div className="mt-1 text-[11px] text-muted">
                              {refund.items.map((item) => `${item.title || item.lineItemId} × ${item.quantity}`).join(', ')}
                            </div>
                          )}
                          {refund.note && <div className="mt-1 text-[11px] text-muted">Note: {refund.note}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selected.cancelledAtUtc && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                    This order was cancelled on {formatDateTime(selected.cancelledAtUtc)}.
                  </p>
                )}
                {!selected.canCancel && !selected.canRefund && !selected.canFulfill && !selected.cancelledAtUtc && (
                  <p className="text-[11px] text-muted">No cancel, refund or fulfillment actions are available for this order in its current state.</p>
                )}
                <p className="text-[11px] text-muted">
                  Shopify order ID {selected.shopifyOrderId}
                </p>
              </>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold', statusTone(status))}>{status || '—'}</span>;
}

function OrderMetric({ label, value, tone }: { label: string; value: string; tone?: 'rose' }) {
  return (
    <div className="rounded-xl border border-line bg-surface2/50 p-3">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">{label}</div>
      <div className={cn('mt-1 truncate text-sm font-bold', tone === 'rose' ? 'text-rose-600 dark:text-rose-400' : 'text-ink')}>{value}</div>
    </div>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-xs font-bold text-ink">{label}</div>
        <div className="text-[11px] text-muted">{hint}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}
