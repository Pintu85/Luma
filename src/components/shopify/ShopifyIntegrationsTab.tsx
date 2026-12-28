import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Loader2, Plug, ShieldCheck, Store } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ShopifyConnectCard, useShopifyGate } from '@/components/shopify/ShopifyShared';
import { cn, formatDateTime } from '@/lib/utils';

/** Settings → Integrations tab content for Shopify. */
export function ShopifyIntegrationsTab() {
  const gate = useShopifyGate();

  if (!gate.liveMode) {
    return (
      <div className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
            <Plug className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-ink">Integrations</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Sign in with the Luma API and switch to Real data to connect and manage integrations.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (gate.loading && !gate.status) {
    return (
      <div className="card flex items-center justify-center gap-2.5 p-10 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Checking integrations…
      </div>
    );
  }

  if (gate.error && !gate.status) {
    return (
      <div className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
            <Plug className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-ink">Integrations</h2>
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{gate.error}</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => void gate.reload()}>Try again</Button>
          </div>
        </div>
      </div>
    );
  }

  const store = gate.status?.store ?? null;
  const connected = gate.connected;

  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
            <Plug className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-ink">Integrations</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Connect the tools that {gate.businessName || 'your business'} uses. Each business connects its own accounts.
            </p>
          </div>
        </div>
      </div>

      {connected && store ? (
        <div className="card p-5 sm:p-6" aria-label="Shopify integration">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#95BF47] text-white">
                <Store className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold tracking-tight text-ink">Shopify</h3>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    Connected
                  </span>
                </div>
                <div className="mt-1 text-[13px] font-semibold text-ink">{store.storeName || store.shopDomain}</div>
                <div className="text-[11.5px] text-muted">
                  {store.shopDomain} · {store.currencyCode} · synced {store.lastSyncedAtUtc ? formatDateTime(store.lastSyncedAtUtc) : 'not yet'}
                </div>
                {store.missingScopes.length > 0 && (
                  <div className="mt-1.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                    Missing scopes: {store.missingScopes.join(', ')}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Encrypted tokens</span>
                  <span className={cn('inline-flex items-center gap-1.5', store.webhookRegistered ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {store.webhookRegistered ? 'Webhooks active' : 'Webhooks not registered'}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link
                to="/shopify"
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-700"
              >
                Open Shopify <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/shopify/settings"
                className="inline-flex h-10 items-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-soft transition hover:border-brand-300"
              >
                Manage
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-2 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { to: '/shopify', label: 'Overview' },
              { to: '/shopify/products', label: 'Products' },
              { to: '/shopify/orders', label: 'Orders' },
              { to: '/shopify/customers', label: 'Customers' },
              { to: '/shopify/inventory', label: 'Inventory' },
              { to: '/shopify/analytics', label: 'Sales Analytics' },
            ].map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="rounded-xl border border-line px-3 py-2.5 text-center text-xs font-semibold text-ink transition hover:border-brand-200 hover:bg-brand-50/60 dark:hover:border-brand-500/30 dark:hover:bg-white/[0.04]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      ) : store ? (
        <div className="card p-5 sm:p-6">
          <h3 className="text-sm font-bold text-ink">Shopify store status: {store.status.replace(/_/g, ' ')}</h3>
          <p className="mt-1 text-xs text-muted">
            Reconnect {store.shopDomain} to resume syncing and order actions.
          </p>
          <div className="mt-4">
            <ShopifyConnectCard gate={gate} />
          </div>
        </div>
      ) : gate.status?.configured === false ? (
        <div className="card p-5 sm:p-6">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Store className="h-4 w-4 text-[#95BF47]" aria-hidden="true" />
            Shopify
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Shopify is not configured on this API server. Add <code className="rounded bg-ink/5 px-1.5 py-0.5">SHOPIFY_CLIENT_ID</code>,{' '}
            <code className="rounded bg-ink/5 px-1.5 py-0.5">SHOPIFY_CLIENT_SECRET</code>,{' '}
            <code className="rounded bg-ink/5 px-1.5 py-0.5">SHOPIFY_REDIRECT_URI</code> and{' '}
            <code className="rounded bg-ink/5 px-1.5 py-0.5">SHOPIFY_API_VERSION</code> to the backend environment and restart the API.
          </p>
        </div>
      ) : (
        <div>
          <h3 className="mb-3 flex items-center gap-2 px-1 text-sm font-bold text-ink">
            <Store className="h-4 w-4 text-[#95BF47]" aria-hidden="true" />
            Shopify
          </h3>
          <ShopifyConnectCard gate={gate} />
        </div>
      )}
    </div>
  );
}
