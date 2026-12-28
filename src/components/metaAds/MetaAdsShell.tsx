import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { AlertTriangle, Lock, Megaphone, Plug, RefreshCw, ServerOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { cn, errorMessage } from '@/lib/utils';
import {
  accountProblem,
  fetchMetaAdsStatus,
  rememberAccount,
  rememberedAccount,
  startMetaAdsConnect,
  type MetaAdAccount,
  type MetaAdsFeature,
  type MetaAdsStatus,
} from '@/services/metaAdsApi';
import { useAppStore } from '@/store/useAppStore';

export interface MetaAdsContext {
  businessId: string;
  status: MetaAdsStatus;
  accounts: MetaAdAccount[];
  account: MetaAdAccount | null;
  has: (feature: MetaAdsFeature) => boolean;
  reloadStatus: () => Promise<void>;
  reconnect: () => Promise<void>;
}

const TABS = [
  { to: '/meta-ads', label: 'Overview', end: true },
  { to: '/meta-ads/campaigns', label: 'Campaigns' },
  { to: '/meta-ads/new', label: 'New campaign' },
  { to: '/meta-ads/assistant', label: 'AI Ads Assistant' },
  { to: '/meta-ads/accounts', label: 'Ad accounts' },
];

interface Props {
  title: string;
  description: string;
  /** Page needs a connected ad account (the accounts page does not). */
  needsAccount?: boolean;
  /** Plan feature the page needs, beyond Meta Ads reporting. */
  feature?: MetaAdsFeature;
  actions?: (ctx: MetaAdsContext) => ReactNode;
  children: (ctx: MetaAdsContext) => ReactNode;
}

/** Frame shared by the Meta Ads pages: loads the connection state and the selected ad account. */
export function MetaAdsShell({ title, description, needsAccount = true, feature, actions, children }: Props) {
  const authMode = useAppStore((s) => s.authMode);
  const businessId = useAppStore((s) => s.activeBusinessId);
  const toast = useAppStore((s) => s.toast);
  const [status, setStatus] = useState<MetaAdsStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const load = useCallback(async () => {
    if (authMode !== 'api' || !businessId) return;
    setLoading(true);
    setError('');
    try {
      setStatus(await fetchMetaAdsStatus(businessId));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [authMode, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const accounts = useMemo(() => status?.accounts ?? [], [status]);

  useEffect(() => {
    if (!businessId || accounts.length === 0) {
      setSelectedId(null);
      return;
    }
    const remembered = rememberedAccount(businessId);
    setSelectedId(accounts.some((a) => a.id === remembered) ? remembered : accounts[0].id);
  }, [accounts, businessId]);

  const account = accounts.find((a) => a.id === selectedId) ?? null;

  const reconnect = useCallback(async () => {
    if (!businessId) return;
    setConnecting(true);
    try {
      const { url } = await startMetaAdsConnect(businessId);
      window.location.assign(url);
    } catch (err) {
      toast(errorMessage(err), 'error');
      setConnecting(false);
    }
  }, [businessId, toast]);

  const ctx: MetaAdsContext | null = status
    ? { businessId, status, accounts, account, has: (f) => status.features.includes(f), reloadStatus: load, reconnect }
    : null;

  const header = (
    <PageHeader
      eyebrow="Marketing · Meta Ads"
      icon={Megaphone}
      title={title}
      description={description}
      actions={
        ctx && (
          <>
            {accounts.length > 0 && needsAccount && (
              <Select
                aria-label="Ad account"
                value={selectedId ?? ''}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  rememberAccount(businessId, e.target.value);
                }}
                wrapperClassName="min-w-[220px]"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.currency}
                  </option>
                ))}
              </Select>
            )}
            {actions?.(ctx)}
          </>
        )
      }
    />
  );

  const tabs = (
    <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-line" aria-label="Meta Ads sections">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition-colors',
              isActive ? 'border-brand-500 text-ink' : 'border-transparent text-muted hover:text-ink',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );

  if (authMode !== 'api') {
    return (
      <div>
        {header}
        <div className="card">
          <EmptyState
            icon={ServerOff}
            title="Meta Ads needs the Luma server"
            description="Sign in with the Luma API to connect a Meta Ad Account. Luma does not show sample advertising data."
          />
        </div>
      </div>
    );
  }

  let body: ReactNode;
  if (loading && !status) {
    body = (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="card h-24 animate-pulse bg-surface2/60" />)}
        </div>
        <div className="card h-72 animate-pulse bg-surface2/60" />
      </div>
    );
  } else if (error && !status) {
    body = (
      <div className="card">
        <EmptyState icon={AlertTriangle} title="Could not load Meta Ads" description={error}
          action={<Button variant="secondary" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</Button>} />
      </div>
    );
  } else if (ctx && !ctx.status.configured) {
    body = (
      <div className="card">
        <EmptyState icon={Plug} title="Meta is not set up on this server"
          description="An administrator needs to add the Meta app ID and secret (META_APP_ID, META_APP_SECRET) before ad accounts can be connected." />
      </div>
    );
  } else if (ctx && !ctx.has('meta_ads')) {
    body = <PlanNotice text="Meta Ads reporting is not included in your plan." />;
  } else if (ctx && feature && !ctx.has(feature)) {
    body = (
      <>
        {tabs}
        <PlanNotice text={feature === 'meta_ads_manage'
          ? 'Campaign management (pause, resume and new campaigns) is not included in your plan.'
          : 'The AI Ads Assistant is not included in your plan.'} />
      </>
    );
  } else if (ctx && needsAccount && !ctx.account) {
    body = (
      <>
        {tabs}
        <div className="card">
          <EmptyState icon={Megaphone} title="Connect a Meta Ad Account"
            description="Connect an ad account you manage to see spend, results and campaigns here."
            action={<Link to="/meta-ads/accounts" className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4">Connect an ad account</Link>} />
        </div>
      </>
    );
  } else if (ctx) {
    const problem = ctx.account ? accountProblem(ctx.account) : null;
    const needsReconnect = ctx.account && (ctx.account.status === 'token_expired' || ctx.account.status === 'permission_missing');
    body = (
      <>
        {tabs}
        {problem && needsAccount && (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between" role="alert">
            <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{problem}</span>
            {needsReconnect && <Button size="sm" variant="secondary" loading={connecting} onClick={() => void reconnect()}>Reconnect</Button>}
          </div>
        )}
        {children(ctx)}
      </>
    );
  }

  return (
    <div>
      {header}
      {body}
    </div>
  );
}

function PlanNotice({ text }: { text: string }) {
  return (
    <div className="card">
      <EmptyState icon={Lock} title="Upgrade to use this" description={text}
        action={<Link to="/billing" className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4">See plans</Link>} />
    </div>
  );
}

/** Status pill for a campaign, ad set or ad. */
export function AdStatusBadge({ group }: { group: string }) {
  const tone: Record<string, string> = {
    Active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    Paused: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
    'In review': 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
    'With issues': 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
    Archived: 'bg-surface2 text-muted',
    Deleted: 'bg-surface2 text-muted',
  };
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold', tone[group] ?? 'bg-surface2 text-muted')}>{group}</span>;
}

/** A metric tile. Unavailable values are shown as such, never as 0. */
export function MetricTile({ label, value, hint, unavailable }: { label: string; value: string; hint?: string; unavailable?: boolean }) {
  return (
    <div className="card flex flex-col p-4" title={hint}>
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className={cn('mt-1.5 tracking-tight', unavailable ? 'text-[13px] font-semibold text-muted' : 'text-[22px] font-extrabold text-ink')}>{value}</div>
      {hint && <p className="mt-1 text-[11px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}
