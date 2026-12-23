import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Package, Pencil, Plus, RefreshCw, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import {
  createBillingPackage,
  createBillingPlan,
  fetchBillingOverview,
  fetchBillingPackages,
  fetchBillingPlans,
  fetchBillingSubscriptions,
  fetchUserBilling,
  syncBillingSubscription,
  updateBillingPackage,
  updateBillingPlan,
} from '@/services/adminApi';
import type { AdminBillingOverview, AdminPackage, AdminPackageInput, AdminPlanInput, AdminSubscriptionRow, AdminUserBilling } from '@/services/adminApi';
import { formatDate, formatMoney } from '@/services/subscriptionApi';
import type { FeatureLabel, Plan } from '@/services/subscriptionApi';
import { cn } from '@/lib/utils';

type Tab = 'overview' | 'plans' | 'packages' | 'subscriptions';
const STATUSES = ['', 'Pending', 'Active', 'Cancelled', 'PaymentFailed', 'Expired'];

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Major units (₹499.00) in the form, smallest units (49900 paise) on the wire. */
const toMinor = (value: string): number | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
const toMajor = (value: number | null | undefined): string => (value == null ? '' : String(value / 100));

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-ink">{value}</p>
    </div>
  );
}

export function AdminBilling() {
  const [tab, setTab] = useState<Tab>('overview');
  const tabs: { key: Tab; label: string; icon: typeof CreditCard }[] = [
    { key: 'overview', label: 'Overview', icon: CreditCard },
    { key: 'plans', label: 'Plans', icon: CreditCard },
    { key: 'packages', label: 'Credit packs', icon: Package },
    { key: 'subscriptions', label: 'Subscriptions', icon: Users },
  ];
  return (
    <div>
      <h1 className="text-2xl font-extrabold text-ink">Billing</h1>
      <p className="mt-1 text-sm text-muted">Plans, credit packs and subscriptions. Prices are in the payment currency; changes apply to new checkouts.</p>
      <div className="mt-5 flex flex-wrap gap-1" role="tablist" aria-label="Billing sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn('inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition', tab === t.key ? 'bg-brand-500 text-white' : 'text-muted hover:bg-surface2 hover:text-ink')}
          >
            <t.icon className="h-4 w-4" aria-hidden="true" />{t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === 'overview' && <OverviewTab />}
        {tab === 'plans' && <PlansTab />}
        {tab === 'packages' && <PackagesTab />}
        {tab === 'subscriptions' && <SubscriptionsTab />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ overview

function OverviewTab() {
  const [data, setData] = useState<AdminBillingOverview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchBillingOverview().then(setData).catch((err) => setError(errorText(err, 'Could not load the billing overview.')));
  }, []);
  if (error) return <p role="alert" className="text-sm text-rose-600">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Loading…</p>;
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        <span className={cn('rounded-full px-2.5 py-1 font-bold', data.paymentsConfigured ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/10 text-rose-700')}>
          Razorpay keys: {data.paymentsConfigured ? 'set' : 'missing'}
        </span>
        <span className={cn('rounded-full px-2.5 py-1 font-bold', data.webhookConfigured ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700')}>
          Webhook secret: {data.webhookConfigured ? 'set' : 'missing'}
        </span>
        <span className="rounded-full bg-surface2 px-2.5 py-1 font-bold text-muted">{data.testMode ? 'Test mode' : 'Live mode'}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Paying users" value={data.totalPayingUsers} />
        <Stat label="Active subscriptions" value={data.activeSubscriptions} />
        <Stat label="Cancelling" value={data.cancellingSubscriptions} />
        <Stat label="Free users" value={data.freeUsers} />
        <Stat label="Expired" value={data.expiredSubscriptions} />
        <Stat label="Failed payments" value={data.failedPayments} />
        {data.revenue.length === 0
          ? <Stat label="Revenue" value="—" />
          : data.revenue.map((r) => <Stat key={r.currency} label={`Revenue (${r.payments} payments)`} value={formatMoney(r.amount, r.currency)} />)}
      </div>
      <p className="mt-3 text-xs text-muted">Revenue is the sum of verified payments recorded by Luma, net of refunds. Check Razorpay's dashboard for settlements and fees.</p>
    </div>
  );
}

function formatStorageMb(mb: number): string {
  return mb >= 1024 ? `${+(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

// ------------------------------------------------------------------ plans

const emptyPlan: AdminPlanInput = {
  code: '', name: '', description: '', isActive: false, sortOrder: 10, monthlyPrice: null, yearlyPrice: null,
  monthlyCredits: 100, maxBusinesses: 1, maxSocialAccounts: 2, maxAdAccounts: 1, storageLimitMb: 10240, features: [], highlights: [],
};

function PlansTab() {
  const [plans, setPlans] = useState<{ plan: Plan; subscribers: number }[]>([]);
  const [features, setFeatures] = useState<FeatureLabel[]>([]);
  const [currency, setCurrency] = useState('INR');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ id: string | null; isFree: boolean; input: AdminPlanInput } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchBillingPlans();
      setPlans(data.plans);
      setFeatures(data.features);
      setCurrency(data.currency);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Could not load plans.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const edit = (plan: Plan) => setEditing({
    id: plan.id,
    isFree: plan.isFree,
    input: {
      code: plan.code, name: plan.name, description: plan.description, isActive: plan.isActive, sortOrder: plan.sortOrder,
      monthlyPrice: plan.monthlyPrice, yearlyPrice: plan.yearlyPrice, monthlyCredits: plan.monthlyCredits,
      maxBusinesses: plan.maxBusinesses, maxSocialAccounts: plan.maxSocialAccounts, maxAdAccounts: plan.maxAdAccounts ?? 1, storageLimitMb: plan.storageLimitMb ?? 0,
      features: plan.features, highlights: plan.highlights,
    },
  });

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing({ id: null, isFree: false, input: emptyPlan })}><Plus className="h-4 w-4" aria-hidden="true" />New plan</Button>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
      {loading && plans.length === 0 ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>{['Plan', 'Status', 'Monthly', 'Yearly', 'Credits / mo', 'Limits', 'Subscribers', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {plans.map(({ plan, subscribers }) => (
                <tr key={plan.id} className="border-t border-line">
                  <td className="px-4 py-3"><span className="font-semibold text-ink">{plan.name}</span><span className="block font-mono text-xs text-muted">{plan.code}</span></td>
                  <td className="px-4 py-3">{plan.isFree ? 'Free (default)' : plan.isActive ? 'On sale' : 'Hidden'}</td>
                  <td className="px-4 py-3">{plan.isFree ? '—' : formatMoney(plan.monthlyPrice, plan.currency)}</td>
                  <td className="px-4 py-3">{plan.isFree ? '—' : formatMoney(plan.yearlyPrice, plan.currency)}</td>
                  <td className="px-4 py-3">{plan.monthlyCredits}</td>
                  <td className="px-4 py-3 text-xs">{plan.maxBusinesses} businesses · {plan.maxSocialAccounts} social · {plan.maxAdAccounts ?? 1} ad accounts · {plan.storageLimitMb ? formatStorageMb(plan.storageLimitMb) : 'unlimited'} storage</td>
                  <td className="px-4 py-3">{subscribers}</td>
                  <td className="px-4 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => edit(plan)}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Changing a price creates a new Razorpay plan for new checkouts. Existing subscribers keep the price they signed up at.</p>
      {editing && (
        <PlanEditor
          key={editing.id ?? 'new'}
          state={editing}
          features={features}
          currency={currency}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load(); }}
        />
      )}
    </div>
  );
}

function PlanEditor({ state, features, currency, onClose, onSaved }: {
  state: { id: string | null; isFree: boolean; input: AdminPlanInput };
  features: FeatureLabel[];
  currency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    ...state.input,
    monthly: toMajor(state.input.monthlyPrice),
    yearly: toMajor(state.input.yearlyPrice),
    highlightsText: state.input.highlights.join('\n'),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    if (saving) return;
    const monthlyPrice = state.isFree ? null : toMinor(form.monthly);
    const yearlyPrice = state.isFree ? null : toMinor(form.yearly);
    if (Number.isNaN(monthlyPrice) || Number.isNaN(yearlyPrice)) { setError('Prices must be numbers.'); return; }
    const input: AdminPlanInput = {
      code: form.code.trim().toLowerCase(), name: form.name.trim(), description: form.description.trim(),
      isActive: state.isFree ? true : form.isActive, sortOrder: Number(form.sortOrder) || 0,
      monthlyPrice, yearlyPrice, monthlyCredits: Number(form.monthlyCredits) || 0,
      maxBusinesses: Number(form.maxBusinesses) || 0, maxSocialAccounts: Number(form.maxSocialAccounts) || 0,
      maxAdAccounts: Math.max(0, Math.round(Number(form.maxAdAccounts) || 0)),
      storageLimitMb: Math.max(0, Math.round(Number(form.storageLimitMb) || 0)),
      features: form.features, highlights: form.highlightsText.split('\n').map((h) => h.trim()).filter(Boolean),
    };
    setSaving(true);
    setError('');
    try {
      if (state.id) await updateBillingPlan(state.id, input); else await createBillingPlan(input);
      onSaved();
    } catch (err) {
      setError(errorText(err, 'Could not save the plan.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={state.id ? `Edit ${state.input.name}` : 'New plan'}
      description={state.isFree ? 'The free plan applies to every user without a paid plan. It cannot be priced or hidden.' : `Prices in ${currency}.`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => void save()} loading={saving}>Save plan</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
        <label className="label">Code<input className="input mt-1 w-full font-mono" value={form.code} disabled={Boolean(state.id)} onChange={(e) => set('code', e.target.value)} placeholder="growth" /></label>
        <label className="label">Name<input className="input mt-1 w-full" value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label className="label sm:col-span-2">Description<input className="input mt-1 w-full" value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
        {!state.isFree && (
          <>
            <label className="label">Monthly price ({currency})<input className="input mt-1 w-full" inputMode="decimal" value={form.monthly} onChange={(e) => set('monthly', e.target.value)} placeholder="499" /></label>
            <label className="label">Yearly price ({currency}, optional)<input className="input mt-1 w-full" inputMode="decimal" value={form.yearly} onChange={(e) => set('yearly', e.target.value)} placeholder="4990" /></label>
          </>
        )}
        <label className="label">Credits per month<input className="input mt-1 w-full" type="number" min={0} value={form.monthlyCredits} onChange={(e) => set('monthlyCredits', Number(e.target.value))} /></label>
        <label className="label">Sort order<input className="input mt-1 w-full" type="number" value={form.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} /></label>
        <label className="label">Max businesses<input className="input mt-1 w-full" type="number" min={0} value={form.maxBusinesses} onChange={(e) => set('maxBusinesses', Number(e.target.value))} /></label>
        <label className="label">Max social accounts<input className="input mt-1 w-full" type="number" min={0} value={form.maxSocialAccounts} onChange={(e) => set('maxSocialAccounts', Number(e.target.value))} /></label>
        <label className="label">Max Meta ad accounts<input className="input mt-1 w-full" type="number" min={0} max={1000} value={form.maxAdAccounts} onChange={(e) => set('maxAdAccounts', Number(e.target.value))} /></label>
        <label className="label">Media storage (MB, 0 = no limit)<input className="input mt-1 w-full" type="number" min={0} step={256} value={form.storageLimitMb} onChange={(e) => set('storageLimitMb', Number(e.target.value))} />
          <span className="help mt-1 block">{form.storageLimitMb ? formatStorageMb(Number(form.storageLimitMb)) : 'No limit'}. Checked by the server on every upload.</span></label>
        <fieldset className="sm:col-span-2">
          <legend className="label">Features</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {features.map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={form.features.includes(f.key)}
                  onChange={(e) => set('features', e.target.checked ? [...form.features, f.key] : form.features.filter((k) => k !== f.key))}
                />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="label sm:col-span-2">Highlights (one per line)<textarea className="input mt-1 h-24 w-full" value={form.highlightsText} onChange={(e) => set('highlightsText', e.target.value)} /></label>
        {!state.isFree && (
          <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} />
            On sale (shown to users and available at checkout)
          </label>
        )}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ packages

const emptyPackage: AdminPackageInput = { code: '', name: '', credits: 50, amount: 9900, isActive: false, sortOrder: 10 };

function PackagesTab() {
  const [packages, setPackages] = useState<{ key: string; package: AdminPackage }[]>([]);
  const [currency, setCurrency] = useState('INR');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ key: string | null; input: AdminPackageInput } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchBillingPackages();
      setPackages(data.packages);
      setCurrency(data.currency);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Could not load credit packs.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing({ key: null, input: emptyPackage })}><Plus className="h-4 w-4" aria-hidden="true" />New pack</Button>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
      {loading && packages.length === 0 ? <p className="text-sm text-muted">Loading…</p> : packages.length === 0 ? <p className="text-sm text-muted">No credit packs yet.</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted"><tr>{['Pack', 'Credits', 'Price', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {packages.map(({ key, package: p }) => (
                <tr key={key} className="border-t border-line">
                  <td className="px-4 py-3"><span className="font-semibold text-ink">{p.name}</span><span className="block font-mono text-xs text-muted">{p.code}</span></td>
                  <td className="px-4 py-3">{p.credits}</td>
                  <td className="px-4 py-3">{formatMoney(p.amount, p.currency)}</td>
                  <td className="px-4 py-3">{p.isActive ? 'On sale' : 'Hidden'}{p.currency !== currency.toUpperCase() && <span className="block text-xs text-amber-600">Not sold: currency is {p.currency}</span>}</td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing({ key, input: { code: p.code, name: p.name, credits: p.credits, amount: p.amount, isActive: p.isActive, sortOrder: p.sortOrder } })}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <PackageEditor key={editing.key ?? 'new'} state={editing} currency={currency} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
    </div>
  );
}

function PackageEditor({ state, currency, onClose, onSaved }: { state: { key: string | null; input: AdminPackageInput }; currency: string; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ ...state.input, price: toMajor(state.input.amount) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (saving) return;
    const amount = toMinor(form.price);
    if (amount == null || Number.isNaN(amount)) { setError('Enter a price.'); return; }
    const input: AdminPackageInput = { code: form.code.trim().toLowerCase(), name: form.name.trim(), credits: Number(form.credits) || 0, amount, isActive: form.isActive, sortOrder: Number(form.sortOrder) || 0 };
    setSaving(true);
    setError('');
    try {
      if (state.key) await updateBillingPackage(state.key, input); else await createBillingPackage(input);
      onSaved();
    } catch (err) {
      setError(errorText(err, 'Could not save the pack.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={state.key ? `Edit ${state.input.name}` : 'New credit pack'}
      description={`Price in ${currency}. Existing purchases are not affected.`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => void save()} loading={saving}>Save pack</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
        <label className="label">Code<input className="input mt-1 w-full font-mono" value={form.code} disabled={Boolean(state.key)} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="medium" /></label>
        <label className="label">Name<input className="input mt-1 w-full" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="label">Credits<input className="input mt-1 w-full" type="number" min={1} value={form.credits} onChange={(e) => setForm({ ...form, credits: Number(e.target.value) })} /></label>
        <label className="label">Price ({currency})<input className="input mt-1 w-full" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
        <label className="label">Sort order<input className="input mt-1 w-full" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} /></label>
        <label className="flex items-center gap-2 self-end text-sm text-ink"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />On sale</label>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ subscriptions

function SubscriptionsTab() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; items: AdminSubscriptionRow[] } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [detailUser, setDetailUser] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchBillingSubscriptions({ search: query, status, page }));
      setError('');
    } catch (err) {
      setError(errorText(err, 'Could not load subscriptions.'));
    } finally {
      setLoading(false);
    }
  }, [query, status, page]);
  useEffect(() => { void load(); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div>
      <form className="mb-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input className="input w-full pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Email, name or Razorpay subscription id" aria-label="Search subscriptions" />
        </div>
        <select className="input" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Filter by status">
          {STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}
        </select>
        <Button type="submit" variant="secondary" loading={loading}>Search</Button>
      </form>
      {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
      {!data ? <p className="text-sm text-muted">Loading…</p> : data.items.length === 0 ? <p className="text-sm text-muted">No subscriptions match.</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted"><tr>{['User', 'Plan', 'Status', 'Amount', 'Period end', 'Created', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-4 py-3"><span className="font-semibold text-ink">{s.fullName}</span><span className="block text-xs text-muted">{s.email}</span></td>
                  <td className="px-4 py-3">{s.planName}<span className="block text-xs text-muted">{s.billingCycle} · {s.changeKind}</span></td>
                  <td className="px-4 py-3">{s.status}{s.cancelAtPeriodEnd && s.status !== 'Cancelled' ? ' (cancelling)' : ''}<span className="block text-xs text-muted">Razorpay: {s.providerStatus ?? '—'}</span></td>
                  <td className="px-4 py-3">{formatMoney(s.amount, s.currency)}</td>
                  <td className="px-4 py-3">{formatDate(s.currentPeriodEnd)}</td>
                  <td className="px-4 py-3">{formatDate(s.createdAt)}</td>
                  <td className="px-4 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => setDetailUser(s.userId)}>Details</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-xs">
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-muted">Page {page} of {pages}</span>
          <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      {detailUser && <UserBillingModal userId={detailUser} onClose={() => { setDetailUser(null); void load(); }} />}
    </div>
  );
}

function UserBillingModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [data, setData] = useState<AdminUserBilling | null>(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchUserBilling(userId).then(setData).catch((err) => setError(errorText(err, 'Could not load this user\'s billing.')));
  }, [userId]);
  useEffect(load, [load]);

  const sync = async (id: string) => {
    if (syncing) return;
    setSyncing(id);
    try {
      await syncBillingSubscription(id);
      load();
    } catch (err) {
      setError(errorText(err, 'Could not sync with Razorpay.'));
    } finally {
      setSyncing(null);
    }
  };

  return (
    <Modal open onClose={onClose} size="xl" title={data ? `${data.user.fullName} — billing` : 'Billing'} description={data?.user.email ?? undefined}>
      {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
      {!data ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="space-y-6 text-sm">
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Subscriptions</h3>
            {data.subscriptions.length === 0 ? <p className="text-muted">None.</p> : (
              <ul className="divide-y divide-line">
                {data.subscriptions.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-semibold text-ink">{s.plan}</span> · {s.billingCycle} · {formatMoney(s.amount, s.currency)} · {s.status}
                      <span className="block text-xs text-muted">Razorpay {s.providerStatus ?? '—'} · paid through {formatDate(s.paidThroughUtc)}{s.failureReason ? ` · ${s.failureReason}` : ''}</span>
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => void sync(s.id)} loading={syncing === s.id} disabled={syncing !== null && syncing !== s.id}>
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Sync from Razorpay
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Payments</h3>
            {data.payments.length === 0 ? <p className="text-muted">None.</p> : (
              <ul className="divide-y divide-line">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{formatDate(p.paidAtUtc ?? p.createdAtUtc)} · {p.description || p.planId} · {p.status}{p.failureReason ? ` (${p.failureReason})` : ''}</span>
                    <span className="font-mono text-xs text-muted">{formatMoney(p.amount, p.currency)}{p.amountRefunded > 0 ? ` (−${formatMoney(p.amountRefunded, p.currency)})` : ''} · {p.credits} cr · {p.providerPaymentId ?? p.providerOrderId}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">History</h3>
            {data.history.length === 0 ? <p className="text-muted">None.</p> : (
              <ul className="divide-y divide-line">
                {data.history.map((h) => (
                  <li key={h.id} className="py-2">{formatDate(h.createdAtUtc)} · <span className="font-semibold">{h.event}</span>{h.toPlanCode ? ` → ${h.toPlanCode}` : ''} · {h.actor}{h.detail ? <span className="block text-xs text-muted">{h.detail}</span> : null}</li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Credit ledger</h3>
            {data.credits.length === 0 ? <p className="text-muted">None.</p> : (
              <ul className="divide-y divide-line">
                {data.credits.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2 py-1.5">
                    <span>{formatDate(c.createdAtUtc)} · {c.reason}</span>
                    <span className="font-mono text-xs">{c.delta >= 0 ? `+${c.delta}` : c.delta} = {c.balanceAfter}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}
