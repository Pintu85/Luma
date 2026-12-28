import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, History, Megaphone, Plug, Unplug } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { MetaAdsShell, type MetaAdsContext } from '@/components/metaAds/MetaAdsShell';
import { cn, errorMessage, formatDateTime, relativeTime } from '@/lib/utils';
import {
  accountProblem,
  connectMetaAdAccounts,
  disconnectMetaAdAccount,
  fetchMetaAdsAudit,
  fetchMetaAdsPending,
  rememberAccount,
  type MetaAdAccount,
  type MetaAdsAuditItem,
  type MetaAdsPending,
} from '@/services/metaAdsApi';
import { useAppStore } from '@/store/useAppStore';

const ERROR_TEXT: Record<string, string> = {
  cancelled: 'The Meta login was cancelled. Nothing was connected.',
  denied: 'Meta did not allow the login. Try again.',
  missing_code: 'Meta did not complete the login. Try again.',
  invalid_state: 'The login link expired or was already used. Start the connection again.',
  permission_declined: 'Luma needs permission to read your ad accounts (ads_read). Connect again and allow it.',
  no_ad_accounts: 'This Meta login has no ad accounts. Ask the ad account owner to give you an advertiser role, or create one in Meta Business Settings.',
  connect_failed: 'Luma could not finish connecting to Meta. Try again in a moment.',
};

export function MetaAdsAccounts() {
  return (
    <MetaAdsShell title="Ad accounts" description="Connect the Meta Ad Accounts you manage. Each business can have its own." needsAccount={false}>
      {(ctx) => <AccountsBody ctx={ctx} />}
    </MetaAdsShell>
  );
}

function AccountsBody({ ctx }: { ctx: MetaAdsContext }) {
  const toast = useAppStore((s) => s.toast);
  const businesses = useAppStore((s) => s.businesses);
  const [params, setParams] = useSearchParams();
  const [pending, setPending] = useState<MetaAdsPending | null>(null);
  const [pendingError, setPendingError] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [toRemove, setToRemove] = useState<MetaAdAccount | null>(null);
  const [removing, setRemoving] = useState(false);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const session = params.get('metaAds') === 'select' ? params.get('session') : null;
  const errorReason = params.get('metaAds') === 'error' ? params.get('reason') : null;

  useEffect(() => {
    if (!session) return;
    let alive = true;
    fetchMetaAdsPending(session)
      .then((p) => {
        if (!alive) return;
        setPending(p);
        setChosen(p.accounts.filter((a) => !a.alreadyConnected).slice(0, 1).map((a) => a.adAccountId));
      })
      .catch((err) => alive && setPendingError(errorMessage(err)));
    return () => { alive = false; };
  }, [session]);

  const clearParams = () => setParams({}, { replace: true });

  const connect = async () => {
    setConnecting(true);
    try {
      await ctx.reconnect();
    } finally {
      setConnecting(false);
    }
  };

  const save = async () => {
    if (!session || !pending || chosen.length === 0) return;
    setSaving(true);
    try {
      const { accounts } = await connectMetaAdAccounts(session, pending.businessId, chosen);
      const first = accounts.find((a) => chosen.includes(a.adAccountId));
      if (first) rememberAccount(pending.businessId, first.id);
      toast(chosen.length === 1 ? 'Ad account connected.' : `${chosen.length} ad accounts connected.`, 'success');
      setPending(null);
      clearParams();
      await ctx.reloadStatus();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!toRemove) return;
    setRemoving(true);
    try {
      await disconnectMetaAdAccount(toRemove.id);
      toast(`${toRemove.name} disconnected.`, 'success');
      setToRemove(null);
      await ctx.reloadStatus();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setRemoving(false);
    }
  };

  const businessName = (id: string) => businesses.find((b) => b.id === id)?.name ?? 'this business';
  const atLimit = ctx.status.connectedAdAccounts >= ctx.status.maxAdAccounts;

  return (
    <div className="space-y-5">
      {errorReason && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-300/60 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" role="alert">
          <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{ERROR_TEXT[errorReason] ?? ERROR_TEXT.connect_failed}</span>
          <button type="button" className="text-xs font-semibold underline" onClick={clearParams}>Dismiss</button>
        </div>
      )}

      {session && (
        <section className="card p-5">
          <h2 className="text-base font-bold text-ink">Choose the ad accounts to connect to {pending ? businessName(pending.businessId) : 'this business'}</h2>
          {pendingError && <p className="mt-2 text-sm text-rose-600 dark:text-rose-300">{pendingError}</p>}
          {!pending && !pendingError && <div className="mt-3 h-24 animate-pulse rounded-xl bg-surface2/60" />}
          {pending && (
            <>
              <p className="mt-1 text-sm text-muted">
                Meta granted: {pending.grantedScopes.join(', ')}.{' '}
                {pending.canManage ? 'Luma can report on and manage campaigns.' : 'Luma can show reports only (no campaign changes).'}
              </p>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
                {pending.accounts.map((a) => (
                  <li key={a.adAccountId}>
                    <label className="flex cursor-pointer items-start gap-3 p-3 text-sm">
                      <input type="checkbox" className="mt-1" checked={chosen.includes(a.adAccountId)}
                        onChange={(e) => setChosen(e.target.checked ? [...chosen, a.adAccountId] : chosen.filter((id) => id !== a.adAccountId))} />
                      <span className="flex-1">
                        <span className="font-semibold text-ink">{a.name}</span>
                        {a.alreadyConnected && <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Connected · reconnect</span>}
                        <span className="block text-xs text-muted">ID {a.adAccountId} · {a.currency} · {a.timezoneName ?? 'time zone not shown'}{a.businessName ? ` · ${a.businessName}` : ''}</span>
                        {a.accountStatus !== 1 && <span className="block text-xs text-amber-700 dark:text-amber-300">Meta status: {a.accountStatusLabel}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button loading={saving} disabled={chosen.length === 0} onClick={() => void save()}>Connect {chosen.length > 1 ? `${chosen.length} accounts` : 'account'}</Button>
                <Button variant="ghost" onClick={() => { setPending(null); clearParams(); }}>Cancel</Button>
                <span className="text-xs text-muted">Your plan allows {ctx.status.maxAdAccounts} connected ad account(s); {ctx.status.connectedAdAccounts} in use.</span>
              </div>
            </>
          )}
        </section>
      )}

      <section className="card p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-ink">Connected to {businessName(ctx.businessId)}</h2>
            <p className="text-sm text-muted">{ctx.status.connectedAdAccounts} of {ctx.status.maxAdAccounts} ad account(s) used across your businesses.</p>
          </div>
          <Button loading={connecting} disabled={atLimit && ctx.accounts.length === 0} onClick={() => void connect()}>
            <Plug className="h-4 w-4" />{ctx.accounts.length ? 'Connect or reconnect' : 'Connect Meta Ads'}
          </Button>
        </div>
        {atLimit && <p className="mb-3 text-xs text-muted">You have reached your plan's ad account limit. Reconnecting an existing account still works; disconnect one or upgrade to add more.</p>}

        {ctx.accounts.length === 0 ? (
          <EmptyState icon={Megaphone} title="No ad account connected"
            description="Luma asks Meta only for permission to read your ad accounts (and to manage campaigns if your plan includes it). It never changes your billing or payment settings." />
        ) : (
          <ul className="space-y-3">
            {ctx.accounts.map((a) => {
              const problem = accountProblem(a);
              return (
                <li key={a.id} className="rounded-2xl border border-line p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink">{a.name}</span>
                        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold',
                          a.status === 'connected' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300')}>
                          {a.status === 'connected' ? 'Connected' : a.status === 'token_expired' ? 'Expired' : 'Permission missing'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-muted">ID {a.adAccountId} · {a.currency} · {a.timezoneName ?? 'time zone not shown'}{a.metaBusinessName ? ` · ${a.metaBusinessName}` : ''} · Meta status: {a.accountStatusLabel}</div>
                      <div className="mt-1 flex flex-wrap gap-3 text-xs">
                        <span className="flex items-center gap-1">{a.canRead ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}Reports</span>
                        <span className="flex items-center gap-1">{a.canManage ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <AlertTriangle className="h-3.5 w-3.5 text-muted" />}Campaign management{!a.canManage && ' (not granted)'}</span>
                        <span className="text-muted">Connected {formatDateTime(a.connectedAtUtc)}{a.lastSyncedAtUtc ? ` · last report ${relativeTime(a.lastSyncedAtUtc)}` : ''}</span>
                        {a.tokenExpiresAtUtc && <span className="text-muted">Login valid until {formatDateTime(a.tokenExpiresAtUtc)}</span>}
                      </div>
                      {problem && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{problem}</p>}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setHistoryFor(historyFor === a.id ? null : a.id)}><History className="h-3.5 w-3.5" />Changes</Button>
                      <Button size="sm" variant="secondary" onClick={() => setToRemove(a)}><Unplug className="h-3.5 w-3.5" />Disconnect</Button>
                    </div>
                  </div>
                  {historyFor === a.id && <AuditList accountId={a.id} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog open={Boolean(toRemove)} onClose={() => setToRemove(null)} onConfirm={() => void remove()} loading={removing}
        title="Disconnect this ad account?"
        description={`Luma deletes its stored Meta login for ${toRemove?.name ?? 'this account'} and stops loading its reports. Your campaigns in Meta are not changed or paused.`}
        confirmLabel="Disconnect" />
    </div>
  );
}

function AuditList({ accountId }: { accountId: string }) {
  const [items, setItems] = useState<MetaAdsAuditItem[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchMetaAdsAudit(accountId).then((r) => setItems(r.items)).catch((err) => setError(errorMessage(err)));
  }, [accountId]);
  const label: Record<string, string> = { connect: 'Connected', disconnect: 'Disconnected', pause: 'Paused campaign', resume: 'Turned on campaign', create_campaign: 'Created campaign' };
  return (
    <div className="mt-3 border-t border-line pt-3 text-xs">
      {error && <p className="text-rose-600">{error}</p>}
      {!items && !error && <p className="text-muted">Loading…</p>}
      {items && items.length === 0 && <p className="text-muted">No changes recorded yet.</p>}
      {items && items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap gap-x-2">
              <span className={i.status === 'success' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>{i.status === 'success' ? '✓' : '✕'}</span>
              <span className="font-semibold text-ink">{label[i.action] ?? i.action}</span>
              <span className="text-muted">{i.detail}</span>
              {i.errorCode && <span className="text-muted">(Meta error {i.errorCode})</span>}
              <span className="ml-auto text-muted">{formatDateTime(i.createdAtUtc)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
