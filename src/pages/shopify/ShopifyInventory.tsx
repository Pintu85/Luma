import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Edit3,
  RefreshCw,
  Search,
} from 'lucide-react';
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
import { cn, errorMessage, formatDateTime } from '@/lib/utils';
import {
  listShopifyInventory,
  updateShopifyProductInventory,
  type ShopifyInventoryList,
  type ShopifyInventoryRow,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

const PAGE_SIZE = 20;

function stockTone(status: string): string {
  switch (status) {
    case 'In stock':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'Low stock':
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
    case 'Out of stock':
      return 'bg-rose-500/10 text-rose-700 dark:text-rose-300';
    default:
      return 'bg-ink/[0.06] text-muted';
  }
}

export function ShopifyInventory() {
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);

  const [data, setData] = useState<ShopifyInventoryList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [locationId, setLocationId] = useState('all');
  const [page, setPage] = useState(1);

  const [target, setTarget] = useState<ShopifyInventoryRow | null>(null);
  const [quantity, setQuantity] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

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
      setData(await listShopifyInventory(gate.businessId, { search, status, locationId, page, pageSize: PAGE_SIZE }));
    } catch (err) {
      setError(errorMessage(err) || 'Could not load inventory.');
    } finally {
      setLoading(false);
    }
  }, [gate.businessId, gate.connected, search, status, locationId, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEdit = (row: ShopifyInventoryRow) => {
    setTarget(row);
    setQuantity(String(row.available));
    setActionError('');
    setActionMessage('');
  };

  const saveQuantity = async () => {
    if (!target) return;
    const next = Number(quantity);
    if (!Number.isInteger(next) || next < 0) {
      setActionError('Enter a whole number of 0 or more.');
      return;
    }
    if (next === target.available) {
      setActionError('The new quantity is the same as the current quantity.');
      return;
    }
    setSaving(true);
    setActionError('');
    try {
      const res = await updateShopifyProductInventory(target.productId, {
        businessId: gate.businessId,
        inventoryLevelId: target.id,
        availableQuantity: next,
      });
      const updated = res.items.find((item) => item.id === target.id);
      setActionMessage(res.message || 'Inventory updated on Shopify.');
      toast(res.message || 'Inventory updated on Shopify.', 'success');
      setTarget(updated ?? { ...target, available: next });
      await load();
    } catch (err) {
      const message = errorMessage(err) || 'Shopify did not accept the inventory change.';
      setActionError(message);
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const rows = data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={Boxes}
        title="Inventory"
        description={`Stock levels synced from ${gate.status?.store?.storeName || 'your Shopify store'}. Quantity changes are sent to Shopify and confirmed before they show as saved.`}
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

        {data && (
          <div className="mb-5 grid gap-3 sm:grid-cols-4">
            <Stat label="Tracked rows" value={data.totalCount} />
            <Stat label="Low stock" value={data.lowStockCount} tone="amber" />
            <Stat label="Out of stock" value={data.outOfStockCount} tone="rose" />
            <Stat label="Low-stock threshold" value={data.lowStockThreshold} hint={data.lastSyncedAtUtc ? `Last synced ${formatDateTime(data.lastSyncedAtUtc)}` : 'Not synced yet'} />
          </div>
        )}

        <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search product, variant or SKU…"
              className="input pl-9"
              aria-label="Search inventory"
            />
          </div>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="input w-full cursor-pointer sm:w-44" aria-label="Filter by stock status">
            <option value="all">All stock statuses</option>
            <option value="in_stock">In stock</option>
            <option value="low_stock">Low stock</option>
            <option value="out_of_stock">Out of stock</option>
            <option value="not_tracked">Not tracked</option>
          </select>
          <select value={locationId} onChange={(event) => { setLocationId(event.target.value); setPage(1); }} className="input w-full cursor-pointer sm:w-48" aria-label="Filter by location">
            <option value="all">All locations</option>
            {(data?.locations ?? []).map((location) => (
              <option key={location.id} value={location.id}>{location.name}</option>
            ))}
          </select>
        </div>

        {loading && !data ? (
          <ShopifyLoading label="Loading inventory…" />
        ) : error && !data ? (
          <ShopifyError message={error} onRetry={() => void load()} />
        ) : rows.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Boxes}
              title="No inventory rows"
              description="Inventory levels appear after products and locations are synced from Shopify, or when the current filters match nothing."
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
                      <th className="px-4 py-3 font-bold">Product</th>
                      <th className="px-4 py-3 font-bold">Variant / SKU</th>
                      <th className="px-4 py-3 font-bold">Location</th>
                      <th className="px-4 py-3 font-bold">Available</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 text-right font-bold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((row) => (
                      <tr key={row.id} className="align-middle">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {row.imageUrl ? (
                              <img src={row.imageUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg border border-line object-cover" loading="lazy" />
                            ) : (
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface2 text-muted"><Boxes className="h-4 w-4" aria-hidden="true" /></span>
                            )}
                            <span className="font-semibold text-ink">{row.productTitle}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-ink">{row.variantTitle}</div>
                          <div className="text-[11px] text-muted">{row.sku || 'No SKU'}</div>
                        </td>
                        <td className="px-4 py-3 text-muted">{row.locationName}</td>
                        <td className="px-4 py-3 font-bold text-ink">{row.tracked ? row.available : '—'}</td>
                        <td className="px-4 py-3">
                          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold', stockTone(row.stockStatus))}>{row.stockStatus}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(row)} disabled={!row.tracked || !row.shopifyInventoryItemId}>
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />Update stock
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">Showing {rows.length} of {data?.totalCount ?? 0} rows</span>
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
        open={Boolean(target)}
        onClose={() => !saving && setTarget(null)}
        size="sm"
        title="Update available stock"
        description={target ? `${target.productTitle} · ${target.variantTitle} · ${target.locationName}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={saving}>Close</Button>
            <Button onClick={() => void saveQuantity()} loading={saving} disabled={!target?.tracked || !target?.shopifyInventoryItemId}>
              {saving ? 'Updating Shopify…' : 'Update on Shopify'}
            </Button>
          </>
        }
      >
        {target && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line bg-surface2/50 p-3">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Current available</div>
                <div className="mt-1 text-lg font-extrabold text-ink">{target.available}</div>
              </div>
              <div className="rounded-xl border border-line bg-surface2/50 p-3">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Change</div>
                <div className="mt-1 text-lg font-extrabold text-ink">
                  {quantity.trim() === '' || Number.isNaN(Number(quantity)) ? '—' : `${Number(quantity) - target.available >= 0 ? '+' : ''}${Number(quantity) - target.available}`}
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="inventory-quantity" className="label">New available quantity</label>
              <input
                id="inventory-quantity"
                type="number"
                min={0}
                step={1}
                value={quantity}
                onChange={(event) => { setQuantity(event.target.value); setActionError(''); setActionMessage(''); }}
                className="input"
              />
              <p className="help">Luma sends the difference to Shopify as an inventory adjustment, then reads the level again to confirm.</p>
            </div>
            {actionError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
            )}
            {actionMessage && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                {actionMessage}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function Stat({ label, value, tone, hint }: { label: string; value: number; tone?: 'amber' | 'rose'; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className={cn('mt-1 text-[22px] font-extrabold tracking-tight', tone === 'amber' && 'text-amber-600 dark:text-amber-300', tone === 'rose' && 'text-rose-600 dark:text-rose-400', !tone && 'text-ink')}>
        {value}
      </div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-muted">{hint}</div>}
    </div>
  );
}
