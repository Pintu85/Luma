import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  Store,
  Unplug,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn, errorMessage } from '@/lib/utils';
import {
  generateShopifyMarketingAdvice,
  getShopifyConnectUrl,
  getShopifyStatus,
  type ShopifyMarketingAiResponse,
  type ShopifyStatus,
} from '@/services/shopifyApi';
import { useAppStore } from '@/store/useAppStore';

export interface ShopifyGateState {
  businessId: string;
  businessName: string;
  liveMode: boolean;
  status: ShopifyStatus | null;
  loading: boolean;
  error: string;
  connected: boolean;
  currency: string;
  reload: () => Promise<void>;
}

/** Shared connection state for every Shopify page. */
export function useShopifyGate(): ShopifyGateState {
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);

  const business = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];
  const liveMode = authMode === 'api' && dataMode === 'real';

  const [status, setStatus] = useState<ShopifyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!business || !liveMode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setStatus(await getShopifyStatus(business.id));
    } catch (err) {
      setError(errorMessage(err) || 'Could not load the Shopify connection.');
    } finally {
      setLoading(false);
    }
  }, [business?.id, liveMode]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const store = status?.store ?? null;
  const connected = Boolean(liveMode && status?.configured && status.connected && status.status === 'connected' && store);

  return {
    businessId: business?.id ?? '',
    businessName: business?.name ?? '',
    liveMode,
    status,
    loading,
    error,
    connected,
    currency: store?.currencyCode || 'USD',
    reload,
  };
}

const ERROR_REASONS: Record<string, string> = {
  cancelled: 'You cancelled the Shopify connection.',
  invalid_hmac: 'Shopify rejected the callback signature. Start the connection again.',
  invalid_state: 'The connection request expired. Start again.',
  invalid_shop: 'The store domain did not match the connection request. Start again.',
  missing_parameters: 'Shopify did not return the required connection parameters. Start again.',
  store_in_use: 'This Shopify store is connected to a different business.',
  already_connected: 'This business is connected to a different store. Disconnect it first.',
  exchange_failed: 'Shopify rejected the authorization. Check the Client ID, Client secret and redirect URL.',
  protected_customer_data: 'Shopify denied access to customer data. Check protected customer data approval.',
};

export function shopifyConnectErrorMessage(reason: string | null): string {
  if (!reason) return 'Shopify connection failed. Try again.';
  return ERROR_REASONS[reason] ?? `Shopify connection failed: ${reason}`;
}

/** Connect form used when a business has no connected store (or must reconnect). */
export function ShopifyConnectCard({ gate }: { gate: ShopifyGateState }) {
  const toast = useAppStore((state) => state.toast);
  const [shop, setShop] = useState(gate.status?.store?.shopDomain ?? '');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const storeStatus = gate.status?.status ?? null;
  const configured = gate.status?.configured ?? false;

  useEffect(() => {
    if (gate.status?.store?.shopDomain) setShop(gate.status.store.shopDomain);
  }, [gate.status?.store?.shopDomain]);

  const connect = async () => {
    const value = shop.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(value)) {
      setLocalError('Enter your store domain, like your-store.myshopify.com.');
      return;
    }
    setLocalError('');
    setBusy(true);
    try {
      const res = await getShopifyConnectUrl(gate.businessId, value);
      window.location.href = res.url;
    } catch (err) {
      const message = errorMessage(err) || 'Could not start the Shopify connection.';
      setLocalError(message);
      toast(message, 'error');
      setBusy(false);
    }
  };

  if (!configured) {
    return (
      <div className="card mx-auto max-w-2xl p-6 sm:p-8">
        <StatusIcon tone="amber" icon={AlertTriangle} />
        <h2 className="mt-4 text-lg font-bold tracking-tight text-ink">Shopify is not configured on this server</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Add <code className="rounded bg-ink/5 px-1.5 py-0.5 text-xs">SHOPIFY_CLIENT_ID</code>,{' '}
          <code className="rounded bg-ink/5 px-1.5 py-0.5 text-xs">SHOPIFY_CLIENT_SECRET</code>,{' '}
          <code className="rounded bg-ink/5 px-1.5 py-0.5 text-xs">SHOPIFY_REDIRECT_URI</code> and{' '}
          <code className="rounded bg-ink/5 px-1.5 py-0.5 text-xs">SHOPIFY_API_VERSION</code> to the API
          environment, then restart the API. See <span className="font-semibold">docs/SHOPIFY_SETUP.md</span>.
        </p>
        <div className="mt-5 rounded-xl border border-line bg-surface2/50 p-3.5 text-xs leading-relaxed text-muted">
          No sample or simulated store data is shown here. Once the server is configured, connect {' '}
          {gate.businessName || 'your business'}&rsquo;s Shopify store to start syncing.
        </div>
      </div>
    );
  }

  const statusReason =
    storeStatus === 'reauth_required'
      ? 'The saved Shopify session expired or was revoked. Reconnect the store to continue.'
      : storeStatus === 'token_expired'
        ? 'The Shopify access token expired. Reconnect the store to continue.'
        : storeStatus === 'uninstalled'
          ? 'The Shopify app was uninstalled from this store. Reconnect to continue.'
          : storeStatus === 'connected'
            ? ''
            : storeStatus
              ? `Store status: ${storeStatus}. Reconnect the store.`
              : '';

  return (
    <div className="card mx-auto max-w-2xl overflow-hidden">
      <div className="border-b border-line bg-gradient-to-br from-emerald-50 via-surface to-surface p-6 sm:p-8 dark:from-emerald-500/10">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#95BF47] text-white shadow-soft">
            <Store className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="eyebrow mb-1.5">Shopify integration</div>
            <h2 className="text-xl font-extrabold tracking-tight text-ink">
              {storeStatus ? 'Reconnect your Shopify store' : 'Connect your Shopify store'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {storeStatus && statusReason
                ? statusReason
                : `Connect the Shopify store for ${gate.businessName || 'this business'}. Luma reads products, orders, customers and inventory, and asks for your confirmation before it changes anything.`}
            </p>
          </div>
        </div>
      </div>

      <div className="p-6 sm:p-8">
        <label htmlFor="shopify-shop-domain" className="label">
          Shopify store domain
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="shopify-shop-domain"
            value={shop}
            onChange={(event) => {
              setShop(event.target.value);
              if (localError) setLocalError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void connect();
            }}
            placeholder="your-store.myshopify.com"
            autoComplete="off"
            spellCheck={false}
            className={cn('input flex-1', localError && 'input-error')}
          />
          <Button onClick={() => void connect()} loading={busy} disabled={!shop.trim()}>
            {!busy && <Store className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Opening Shopify…' : storeStatus ? 'Reconnect Shopify' : 'Connect Shopify'}
          </Button>
        </div>
        {localError && <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{localError}</p>}
        <p className="help">
          You will be sent to Shopify to approve access. Luma asks for these scopes:{' '}
          {(gate.status?.requiredScopes ?? []).join(', ') || 'read_products, read_orders and more'}.
        </p>

        <div className="mt-5 grid gap-2.5 rounded-2xl border border-line bg-surface2/50 p-4 text-xs leading-relaxed text-muted sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>Tokens are encrypted on the server and never sent to the browser.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>Each business connects its own store. Data stays isolated per business.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>Product edits, stock changes and order actions go to Shopify first.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>Customer contact data follows Shopify protected customer data rules.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusIcon({
  tone,
  icon: Icon,
}: {
  tone: 'amber' | 'rose' | 'brand';
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <span
      className={cn(
        'flex h-12 w-12 items-center justify-center rounded-2xl',
        tone === 'amber' && 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
        tone === 'rose' && 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
        tone === 'brand' && 'bg-brand-500/10 text-brand-600 dark:text-brand-300',
      )}
    >
      <Icon className="h-6 w-6" aria-hidden="true" />
    </span>
  );
}

/** Wraps page content: handles live mode, loading, errors and disconnected state. */
export function ShopifyGate({
  gate,
  children,
  onRetry,
}: {
  gate: ShopifyGateState;
  children: ReactNode;
  onRetry?: () => void;
}) {
  if (!gate.liveMode) {
    return (
      <div className="card mx-auto max-w-2xl p-6 sm:p-8">
        <StatusIcon tone="brand" icon={Info} />
        <h2 className="mt-4 text-lg font-bold tracking-tight text-ink">Real data mode is off</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Sign in with the Luma API and switch to Real data in the top bar to use the Shopify integration. Shopify
          pages never show sample or simulated store data.
        </p>
      </div>
    );
  }

  if (!gate.businessId) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }

  if (gate.loading && !gate.status) {
    return (
      <div className="card flex items-center justify-center gap-2.5 p-12 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Checking your Shopify connection…
      </div>
    );
  }

  if (gate.error && !gate.status) {
    return (
      <div className="card mx-auto max-w-2xl p-6 text-center sm:p-8">
        <StatusIcon tone="rose" icon={AlertTriangle} />
        <h2 className="mt-4 text-lg font-bold tracking-tight text-ink">Could not check Shopify</h2>
        <p className="mt-2 text-sm text-muted">{gate.error}</p>
        <Button className="mt-5" variant="secondary" onClick={() => onRetry?.()}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!gate.connected) {
    return <ShopifyConnectCard gate={gate} />;
  }

  return <>{children}</>;
}

/** Small banner for stores with missing scopes or webhook registration problems. */
export function ShopifyStoreWarnings({ status }: { status: ShopifyStatus | null }) {
  const store = status?.store;
  if (!store) return null;
  const warnings: string[] = [];
  if (store.missingScopes.length > 0) warnings.push(`Missing Shopify scopes: ${store.missingScopes.join(', ')}. Reconnect the store to grant them.`);
  if (!store.webhookRegistered) warnings.push(store.webhookError || 'Webhooks are not registered. Real-time updates may be delayed until the next sync.');
  if (store.lastSyncError) warnings.push(`Last sync error: ${store.lastSyncError}`);
  if (warnings.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {warnings.map((message) => (
        <div
          key={message}
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3 text-[12.5px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <span>{message}</span>
        </div>
      ))}
    </div>
  );
}

export function ShopifyLoading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="card flex items-center justify-center gap-2.5 p-12 text-sm text-muted">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ShopifyError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="max-w-lg text-sm text-muted">{message}</p>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Try again
        </Button>
      )}
    </div>
  );
}

export function ShopifyNotes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div className="rounded-2xl border border-line bg-surface2/50 p-4">
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
        How these numbers are calculated
      </div>
      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted">
        {notes.map((note) => (
          <li key={note} className="flex items-start gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted" aria-hidden="true" />
            <span>{note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Marketing intelligence panel backed by synced Shopify data and the existing AI provider. */
export function ShopifyMarketingAiPanel({
  businessId,
  disabled = false,
  defaultFocus = '',
}: {
  businessId: string;
  disabled?: boolean;
  defaultFocus?: string;
}) {
  const toast = useAppStore((state) => state.toast);
  const setAiCredits = useAppStore((state) => state.setAiCredits);
  const [focus, setFocus] = useState(defaultFocus);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ShopifyMarketingAiResponse | null>(null);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await generateShopifyMarketingAdvice(businessId, focus.trim() || 'General sales and marketing recommendations', days);
      setResult(res);
      setAiCredits(res.credits);
    } catch (err) {
      const message = errorMessage(err) || 'The AI request failed.';
      setError(message);
      toast(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-5 sm:p-6" aria-label="AI marketing advisor">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold tracking-tight text-ink">AI marketing advisor</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Uses your synced Shopify numbers for the chosen period. Customer names, emails and phone numbers are not
            sent to the AI. Suggestions are not applied automatically.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={focus}
          onChange={(event) => setFocus(event.target.value)}
          maxLength={300}
          placeholder="e.g. Increase repeat orders or clear slow stock"
          className="input flex-1"
          aria-label="Marketing focus"
        />
        <select
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className="input w-full cursor-pointer sm:w-32"
          aria-label="Analysis period"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
        <Button onClick={() => void run()} loading={busy} disabled={disabled}>
          {!busy && <Sparkles className="h-4 w-4" aria-hidden="true" />}
          {busy ? 'Thinking…' : 'Ask AI'}
        </Button>
      </div>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="mt-4 rounded-2xl border border-line bg-surface2/50 p-4">
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {result.provider} · {result.model} · {result.credits} AI credits left
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{result.contextSummary}</p>
          <div className="mt-3 whitespace-pre-wrap break-words text-[13.5px] leading-[1.75] text-ink">{result.reply}</div>
        </div>
      )}
    </section>
  );
}

export function ShopifyDisconnectedIcon() {
  return <Unplug className="h-5 w-5" aria-hidden="true" />;
}
