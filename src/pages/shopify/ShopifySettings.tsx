import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Link2Off,
  Loader2,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  ShopifyGate,
  ShopifyStoreWarnings,
  shopifyConnectErrorMessage,
  useShopifyGate,
} from '@/components/shopify/ShopifyShared';
import { cn, errorMessage, formatDateTime, relativeTime } from '@/lib/utils';
import {
  disconnectShopify,
  getShopifyConnectUrl,
  getShopifySyncStatus,
  startShopifySync,
  updateShopifySettings,
  type ShopifySyncStatus,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

function jobTone(status: string): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'failed':
      return 'bg-rose-500/10 text-rose-700 dark:text-rose-300';
    case 'running':
      return 'bg-brand-500/10 text-brand-700 dark:text-brand-200';
    default:
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
}

export function ShopifySettings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const gate = useShopifyGate();
  const toast = useAppStore((state) => state.toast);
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const setActiveBusiness = useAppStore((state) => state.setActiveBusiness);
  const handledRef = useRef(false);

  const [syncStatus, setSyncStatus] = useState<ShopifySyncStatus | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [threshold, setThreshold] = useState('5');
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const [reconnectShop, setReconnectShop] = useState('');
  const [reconnecting, setReconnecting] = useState(false);

  // Handle the OAuth callback redirect: ?shopify=connected or ?shopify=error&reason=...
  useEffect(() => {
    const result = searchParams.get('shopify');
    if (!result || handledRef.current) return;
    handledRef.current = true;

    const callbackBusinessId = searchParams.get('businessId');
    const reason = searchParams.get('reason');
    const next = new URLSearchParams(searchParams);
    next.delete('shopify');
    next.delete('reason');
    next.delete('businessId');
    setSearchParams(next, { replace: true });

    if (result === 'error') {
      toast(shopifyConnectErrorMessage(reason), 'error');
      return;
    }
    if (result === 'connected') {
      if (callbackBusinessId && callbackBusinessId !== activeBusinessId && businesses.some((b) => b.id === callbackBusinessId)) {
        setActiveBusiness(callbackBusinessId);
      }
      toast('Shopify store connected. The first sync has started.', 'success');
      void gate.reload();
    }
  }, [searchParams, setSearchParams, toast, businesses, activeBusinessId, setActiveBusiness, gate]);

  useEffect(() => {
    if (gate.status?.store) setThreshold(String(gate.status.store.lowStockThreshold));
  }, [gate.status?.store?.lowStockThreshold]);

  const loadSync = useCallback(async () => {
    if (!gate.businessId || !gate.connected) return;
    setSyncLoading(true);
    try {
      setSyncStatus(await getShopifySyncStatus(gate.businessId));
    } catch (err) {
      toast(errorMessage(err) || 'Could not load sync status.', 'error');
    } finally {
      setSyncLoading(false);
    }
  }, [gate.businessId, gate.connected, toast]);

  useEffect(() => {
    void loadSync();
  }, [loadSync]);

  const activeJob = syncStatus?.latestJob && ['queued', 'running'].includes(syncStatus.latestJob.status);

  useEffect(() => {
    if (!activeJob) return;
    const timer = window.setInterval(() => {
      void loadSync();
      void gate.reload();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeJob, loadSync, gate]);

  const syncNow = async (type: 'full' | 'incremental') => {
    setSyncing(true);
    try {
      await startShopifySync(gate.businessId, type);
      toast(type === 'full' ? 'Full sync queued. Data refresh when the worker runs.' : 'Incremental sync queued.', 'success');
      await loadSync();
    } catch (err) {
      toast(errorMessage(err) || 'Could not start the sync.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const saveThreshold = async (event: FormEvent) => {
    event.preventDefault();
    const value = Number(threshold);
    if (!Number.isInteger(value) || value < 0 || value > 100000) {
      toast('Low-stock threshold must be a whole number between 0 and 100000.', 'error');
      return;
    }
    setSavingThreshold(true);
    try {
      await updateShopifySettings(gate.businessId, value);
      toast('Shopify settings saved.', 'success');
      await gate.reload();
    } catch (err) {
      toast(errorMessage(err) || 'Could not save settings.', 'error');
    } finally {
      setSavingThreshold(false);
    }
  };

  const confirmDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectShopify(gate.businessId);
      toast('Shopify store disconnected. Synced store data and tokens were removed.', 'success');
      setDisconnectOpen(false);
      setSyncStatus(null);
      await gate.reload();
    } catch (err) {
      toast(errorMessage(err) || 'Could not disconnect the store.', 'error');
    } finally {
      setDisconnecting(false);
    }
  };

  const startReconnect = async () => {
    const value = reconnectShop.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(value)) {
      toast('Enter your store domain, like your-store.myshopify.com.', 'error');
      return;
    }
    setReconnecting(true);
    try {
      const res = await getShopifyConnectUrl(gate.businessId, value);
      window.location.href = res.url;
    } catch (err) {
      toast(errorMessage(err) || 'Could not start the connection.', 'error');
      setReconnecting(false);
    }
  };

  const store = gate.status?.store ?? null;
  const storeConnected = gate.connected;

  return (
    <div>
      <PageHeader
        eyebrow="Shopify"
        icon={SettingsIcon}
        title="Shopify Settings"
        description={`Connection, sync, webhooks and permissions for ${gate.businessName || 'your business'}.`}
        actions={
          storeConnected ? (
            <>
              <Button variant="secondary" onClick={() => { void gate.reload(); void loadSync(); }} loading={gate.loading || syncLoading}>
                {!(gate.loading || syncLoading) && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                Refresh
              </Button>
              <Button variant="secondary" onClick={() => setReconnectOpen(true)}>
                Reconnect
              </Button>
              <Button variant="danger" onClick={() => setDisconnectOpen(true)}>
                <Link2Off className="h-4 w-4" aria-hidden="true" />
                Disconnect
              </Button>
            </>
          ) : undefined
        }
      />

      <ShopifyGate gate={gate} onRetry={() => void gate.reload()}>
        {store && (
          <div className="space-y-5">
            {!storeConnected && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Store status is <strong>{store.status}</strong>. Reconnect the store to resume syncing and actions.
                </span>
              </div>
            )}
            <ShopifyStoreWarnings status={gate.status} />

            {/* Store connection */}
            <section className="card p-5 sm:p-6" aria-label="Connected store">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#95BF47] text-white">
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold tracking-tight text-ink">{store.storeName || store.shopDomain}</h2>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.08em]',
                          store.status === 'connected'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', store.status === 'connected' ? 'bg-emerald-500' : 'bg-rose-500')} aria-hidden="true" />
                        {store.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="mt-1 text-sm text-muted">{store.shopDomain}</div>
                    <dl className="mt-3 grid gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2">
                      <div><dt className="inline text-muted">Store email: </dt><dd className="inline font-semibold text-ink">{store.storeEmail || '—'}</dd></div>
                      <div><dt className="inline text-muted">Currency: </dt><dd className="inline font-semibold text-ink">{store.currencyCode}</dd></div>
                      <div><dt className="inline text-muted">Timezone: </dt><dd className="inline font-semibold text-ink">{store.ianaTimezone || '—'}</dd></div>
                      <div><dt className="inline text-muted">Token: </dt><dd className="inline font-semibold text-ink">expiring offline</dd></div>
                      <div><dt className="inline text-muted">Connected: </dt><dd className="inline font-semibold text-ink">{formatDateTime(store.connectedAtUtc)}</dd></div>
                      <div><dt className="inline text-muted">Last synced: </dt><dd className="inline font-semibold text-ink">{store.lastSyncedAtUtc ? formatDateTime(store.lastSyncedAtUtc) : 'Not synced yet'}</dd></div>
                    </dl>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 border-t border-line pt-5 lg:grid-cols-2">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Granted scopes
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {store.grantedScopes.length === 0 ? (
                      <span className="text-xs text-muted">No scopes were reported by Shopify.</span>
                    ) : (
                      store.grantedScopes.map((scope) => (
                        <span key={scope} className={cn('chip cursor-default', store.missingScopes.includes(scope) && 'border-rose-300')}>{scope}</span>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                    <Webhook className="h-3.5 w-3.5" aria-hidden="true" />
                    Webhooks
                  </div>
                  <div className="mt-2 text-xs leading-relaxed text-muted">
                    {store.webhookRegistered ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Registered for products, orders, refunds, inventory, fulfillments, customers and app uninstall.
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300">
                        {store.webhookError || 'Webhooks are not registered yet.'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <form onSubmit={saveThreshold} className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-end">
                <div className="sm:max-w-xs sm:flex-1">
                  <label htmlFor="shopify-low-stock" className="label">Low-stock threshold</label>
                  <input
                    id="shopify-low-stock"
                    type="number"
                    min={0}
                    max={100000}
                    step={1}
                    value={threshold}
                    onChange={(event) => setThreshold(event.target.value)}
                    className="input"
                  />
                  <p className="help">Inventory rows at or below this quantity show as low stock.</p>
                </div>
                <Button type="submit" variant="secondary" loading={savingThreshold} disabled={!storeConnected}>
                  {!savingThreshold && <Save className="h-4 w-4" aria-hidden="true" />}
                  Save threshold
                </Button>
              </form>
            </section>

            {/* Sync */}
            <section className="card p-5 sm:p-6" aria-label="Sync">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-[15px] font-bold tracking-tight text-ink">Data sync</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Sync pulls products, inventory, orders, refunds, fulfillments and customers from Shopify into Luma.
                    Webhooks update changes between syncs.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => void syncNow('incremental')} loading={syncing} disabled={!storeConnected}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Incremental sync
                  </Button>
                  <Button onClick={() => void syncNow('full')} loading={syncing} disabled={!storeConnected}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Full sync
                  </Button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Last synced</div>
                  <div className="mt-1 text-sm font-bold text-ink">
                    {syncStatus?.lastSyncedAtUtc ? `${formatDateTime(syncStatus.lastSyncedAtUtc)}` : 'Never'}
                  </div>
                  {syncStatus?.lastSyncedAtUtc && (
                    <div className="text-[11px] text-muted">{relativeTime(syncStatus.lastSyncedAtUtc)}</div>
                  )}
                </div>
                <div className="rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Last sync status</div>
                  <div className="mt-1 text-sm font-bold text-ink">{syncStatus?.lastSyncStatus || '—'}</div>
                </div>
                <div className="rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Latest job</div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-bold text-ink">
                    {syncStatus?.latestJob ? (
                      <>
                        <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-bold', jobTone(syncStatus.latestJob.status))}>
                          {syncStatus.latestJob.status}
                        </span>
                        {syncStatus.latestJob.type} · {syncStatus.latestJob.triggeredBy || 'system'}
                      </>
                    ) : 'No jobs yet'}
                  </div>
                </div>
              </div>

              {syncStatus?.lastSyncError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  {syncStatus.lastSyncError}
                </p>
              )}

              {syncLoading && !syncStatus ? (
                <div className="mt-4 flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Loading sync history…</div>
              ) : (
                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Recent jobs</h3>
                    <div className="mt-2 space-y-2">
                      {(syncStatus?.recentJobs ?? []).length === 0 ? (
                        <p className="text-xs text-muted">No sync jobs yet.</p>
                      ) : (
                        syncStatus!.recentJobs.map((job) => (
                          <div key={job.id} className="rounded-xl border border-line bg-surface2/40 px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-ink">{job.type} sync</span>
                              <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase', jobTone(job.status))}>{job.status}</span>
                            </div>
                            <div className="mt-1 text-[11px] text-muted">
                              {formatDateTime(job.createdAtUtc)} · {job.triggeredBy || 'system'}
                              {job.completedAtUtc ? ` · finished ${relativeTime(job.completedAtUtc)}` : ''}
                            </div>
                            <div className="mt-1 text-[11px] text-muted">
                              {job.productsSynced} products · {job.ordersSynced} orders · {job.customersSynced} customers · {job.inventoryItemsSynced} inventory items
                            </div>
                            {job.errorMessage && <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{job.errorMessage}</div>}
                            {job.message && !job.errorMessage && <div className="mt-1 text-[11px] text-muted">{job.message}</div>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Recent activity</h3>
                    <div className="scroll-thin mt-2 max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {(syncStatus?.recentLogs ?? []).length === 0 ? (
                        <p className="text-xs text-muted">No sync activity yet.</p>
                      ) : (
                        syncStatus!.recentLogs.map((log) => (
                          <div key={log.id} className="flex items-start justify-between gap-3 rounded-xl border border-line px-3 py-2 text-[11.5px]">
                            <div className="min-w-0">
                              <div className="font-semibold text-ink">{log.step}</div>
                              {log.message && <div className="mt-0.5 break-words text-muted">{log.message}</div>}
                            </div>
                            <div className="shrink-0 text-right text-[10.5px] text-muted">
                              <div className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden="true" />{relativeTime(log.createdAtUtc)}</div>
                              <div>{log.itemsProcessed} items</div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </ShopifyGate>

      {/* Reconnect modal */}
      <Modal
        open={reconnectOpen}
        onClose={() => !reconnecting && setReconnectOpen(false)}
        title="Reconnect Shopify store"
        description="Reconnect the same store to renew tokens or grant missing scopes. Your synced data stays in place."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReconnectOpen(false)} disabled={reconnecting}>Cancel</Button>
            <Button onClick={() => void startReconnect()} loading={reconnecting} disabled={!reconnectShop.trim()}>Continue to Shopify</Button>
          </>
        }
      >
        <label htmlFor="shopify-reconnect-domain" className="label">Shopify store domain</label>
        <input
          id="shopify-reconnect-domain"
          value={reconnectShop}
          onChange={(event) => setReconnectShop(event.target.value)}
          placeholder="your-store.myshopify.com"
          className="input"
          autoComplete="off"
          spellCheck={false}
        />
        <p className="help">Shopify will ask you to approve access again. Existing products, orders and customers are not duplicated.</p>
      </Modal>

      <ConfirmDialog
        open={disconnectOpen}
        onClose={() => !disconnecting && setDisconnectOpen(false)}
        onConfirm={() => void confirmDisconnect()}
        loading={disconnecting}
        title="Disconnect Shopify store?"
        description="This deletes the stored encrypted tokens, all synced Shopify products, orders, customers and inventory for this business, and the sync history. Your store on Shopify is not changed. Webhooks are removed when the app is uninstalled."
        confirmLabel={disconnecting ? 'Disconnecting…' : 'Disconnect store'}
        cancelLabel="Keep connected"
      />
    </div>
  );
}
