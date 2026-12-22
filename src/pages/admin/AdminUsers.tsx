import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Loader2, Plus, Search, X } from 'lucide-react';
import type { AdminData } from './AdminLayout';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  createAdminUser,
  disableAdminAccount,
  enableAdminAccount,
  fetchAdminAccount,
  fetchAdminAccounts,
  revokeAdminAccountSessions,
  updateAdminUser,
  verifyAdminAccountEmail,
} from '@/services/adminApi';
import type { AccountStatus, AdminAccountDetail, AdminAccountRow, AdminUser, SaveAdminUser } from '@/services/adminApi';
import { activityLabel } from '@/services/accountApi';
import { cn, formatDateTime } from '@/lib/utils';

interface FormState { fullName: string; email: string; phone: string; password: string; isAdmin: boolean; disabled: boolean; creditAdjustment: string }

function UserDialog({ user, onClose, onSaved }: { user: AdminUser | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const creating = user === null;
  const [form, setForm] = useState<FormState>({
    fullName: user?.fullName ?? '', email: user?.email ?? '', phone: user?.phone ?? '', password: '',
    isAdmin: user?.isAdmin ?? false, disabled: user?.disabled ?? false, creditAdjustment: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const adjustment = form.creditAdjustment.trim() === '' ? undefined : Number(form.creditAdjustment);
    if (adjustment !== undefined && !Number.isInteger(adjustment)) { setError('Credit change must be a whole number.'); setBusy(false); return; }
    const body: SaveAdminUser = {
      fullName: form.fullName, email: form.email, phone: form.phone, isAdmin: form.isAdmin, disabled: form.disabled,
      ...(form.password ? { password: form.password } : {}),
      ...(adjustment ? { creditAdjustment: adjustment } : {}),
    };
    try {
      if (creating) await createAdminUser(body); else await updateAdminUser(user.id, body);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" role="dialog" aria-modal="true" aria-label={creating ? 'Add user' : 'Edit user'}>
      <form onSubmit={submit} className="card max-h-[92vh] w-full max-w-md space-y-3.5 overflow-y-auto p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-ink">{creating ? 'Add user' : 'Edit user'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-muted hover:bg-surface2"><X className="h-4 w-4" /></button>
        </div>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}
        <label className="block text-xs font-bold text-ink">Full name
          <input required value={form.fullName} onChange={(e) => set('fullName', e.target.value)} className="input mt-1 w-full" />
        </label>
        <label className="block text-xs font-bold text-ink">Email
          <input required type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className="input mt-1 w-full" />
        </label>
        <label className="block text-xs font-bold text-ink">Phone <span className="font-normal text-muted">(optional)</span>
          <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} className="input mt-1 w-full" />
        </label>
        <label className="block text-xs font-bold text-ink">{creating ? 'Password' : 'New password'} {!creating && <span className="font-normal text-muted">(leave blank to keep)</span>}
          <input required={creating} type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} className="input mt-1 w-full" />
          <span className="mt-1 block text-[11px] font-normal text-muted">At least 8 characters with a lowercase letter and a number.</span>
        </label>
        <label className="block text-xs font-bold text-ink">
          Add or remove AI credits {!creating && <span className="font-normal text-muted">(now {user.credits})</span>}
          <input inputMode="numeric" placeholder="e.g. 20 or -5" value={form.creditAdjustment} onChange={(e) => set('creditAdjustment', e.target.value)} className="input mt-1 w-full" />
        </label>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-ink">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.isAdmin} onChange={(e) => set('isAdmin', e.target.checked)} className="h-4 w-4 accent-[#6d4aff]" />Admin access</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.disabled} onChange={(e) => set('disabled', e.target.checked)} className="h-4 w-4 accent-[#6d4aff]" />Disabled (can't sign in)</label>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-sm font-bold text-ink hover:border-brand-200">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{creating ? 'Create user' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

const FILTERS: { key: string; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'unverified', label: 'Unverified' },
  { key: 'disabled', label: 'Disabled' },
  { key: 'deleted', label: 'Deleted' },
];

const STATUS_STYLE: Record<AccountStatus, string> = {
  active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  unverified: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  disabled: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  deleted: 'bg-surface2 text-muted',
};

function StatusPill({ status }: { status: AccountStatus }) {
  return <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold capitalize', STATUS_STYLE[status])}>{status}</span>;
}

export function AdminUsers() {
  const { reload: reloadLayout } = useOutletContext<AdminData>();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; items: AdminAccountRow[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<{ user: AdminUser | null } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchAdminAccounts({ search: query, status, page }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, [query, status, page]);
  useEffect(() => { void load(); }, [load]);

  const refreshAll = async () => { await Promise.all([load(), reloadLayout()]); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Users</h1>
          <p className="mt-1 text-sm text-muted">{data ? `${data.total} matching accounts.` : 'Loading accounts…'}</p>
        </div>
        <button type="button" onClick={() => setDialog({ user: null })} className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm">
          <Plus className="h-4 w-4" aria-hidden="true" />Add user
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form className="relative min-w-[240px] flex-1" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email, then press Enter" aria-label="Search users" className="input w-full pl-9" />
        </form>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button key={f.key || 'all'} type="button" aria-pressed={status === f.key} onClick={() => { setPage(1); setStatus(f.key); }}
              className={cn('rounded-lg px-3 py-1.5 text-xs font-bold transition', status === f.key ? 'bg-brand-500 text-white' : 'text-muted hover:bg-surface2 hover:text-ink')}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

      <section className="card overflow-x-auto p-5">
        {!data ? <p className="text-sm text-muted">Loading…</p> : (
          <table className="w-full min-w-[860px] text-left text-sm" aria-busy={loading}>
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">Name</th><th className="pb-2 pr-3">Status</th><th className="pb-2 pr-3">Plan</th><th className="pb-2 pr-3">Registered</th>
                <th className="pb-2 pr-3">Last sign-in</th><th className="pb-2 pr-3 text-right">Credits</th><th className="pb-2 pr-3 text-right">Businesses</th><th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {data.items.map((user) => (
                <tr key={user.id} className="border-t border-line">
                  <td className="py-2.5 pr-3">
                    <span className="font-semibold text-ink">{user.fullName}</span>
                    {user.isAdmin && <span className="ml-2 rounded-full bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold text-brand-700 dark:text-brand-200">Admin</span>}
                    <div className="text-[12px] text-muted">{user.email}</div>
                  </td>
                  <td className="py-2.5 pr-3"><StatusPill status={user.status} /></td>
                  <td className="py-2.5 pr-3 text-ink">{user.plan}{user.planStatus !== 'Free' && user.planStatus !== 'Active' && <div className="text-[11px] text-muted">{user.planStatus}</div>}</td>
                  <td className="py-2.5 pr-3 text-muted">{formatDateTime(user.createdAtUtc)}</td>
                  <td className="py-2.5 pr-3 text-muted">{user.lastLoginAtUtc ? formatDateTime(user.lastLoginAtUtc) : '—'}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-ink">{user.credits}</td>
                  <td className="py-2.5 pr-3 text-right text-ink">{user.businesses}</td>
                  <td className="py-2.5 text-right"><button type="button" onClick={() => setDetailId(user.id)} className="text-xs font-bold text-brand-600 hover:underline">Details</button></td>
                </tr>
              ))}
              {data.items.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-muted">No users match.</td></tr>}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-muted">Page {page} of {pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </section>

      {detailId && (
        <AccountDetail
          id={detailId}
          onClose={() => setDetailId(null)}
          onChanged={refreshAll}
          onEdit={(user) => { setDetailId(null); setDialog({ user }); }}
        />
      )}
      {dialog && <UserDialog key={dialog.user?.id ?? 'new'} user={dialog.user} onClose={() => setDialog(null)} onSaved={refreshAll} />}
    </div>
  );
}

function AccountDetail({ id, onClose, onChanged, onEdit }: { id: string; onClose: () => void; onChanged: () => Promise<void>; onEdit: (user: AdminUser) => void }) {
  const [data, setData] = useState<AdminAccountDetail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    fetchAdminAccount(id).then(setData).catch((err) => setError(err instanceof Error ? err.message : 'Could not load this account.'));
  }, [id]);
  useEffect(load, [load]);

  const act = async (key: string, run: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(key);
    setError('');
    try {
      await run();
      setNotice(done);
      load();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work.');
    } finally {
      setBusy(null);
    }
  };

  const editable = data && data.status !== 'deleted';
  return (
    <Modal open onClose={onClose} size="xl" title={data ? data.fullName : 'Account'} description={data?.email ?? undefined}>
      {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
      {notice && <p role="status" className="mb-3 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {!data ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="space-y-6 text-sm">
          <dl className="grid gap-3 sm:grid-cols-3">
            <div><dt className="text-xs text-muted">Status</dt><dd className="mt-1"><StatusPill status={data.status} /></dd></div>
            <div><dt className="text-xs text-muted">Registered</dt><dd className="mt-1 font-semibold text-ink">{formatDateTime(data.createdAtUtc)}</dd></div>
            <div><dt className="text-xs text-muted">Last sign-in</dt><dd className="mt-1 font-semibold text-ink">{data.lastLoginAtUtc ? formatDateTime(data.lastLoginAtUtc) : '—'}</dd></div>
            <div><dt className="text-xs text-muted">Plan</dt><dd className="mt-1 font-semibold text-ink">{data.subscription.plan} · {data.subscription.status}{data.subscription.billingCycle ? ` (${data.subscription.billingCycle})` : ''}</dd></div>
            <div><dt className="text-xs text-muted">Access until</dt><dd className="mt-1 font-semibold text-ink">{data.subscription.accessEndsAtUtc ? formatDateTime(data.subscription.accessEndsAtUtc) : '—'}{data.subscription.cancelAtPeriodEnd ? ' (cancelling)' : ''}</dd></div>
            <div><dt className="text-xs text-muted">Credits · signed-in devices</dt><dd className="mt-1 font-semibold text-ink">{data.credits} · {data.activeSessions}</dd></div>
            <div><dt className="text-xs text-muted">Phone</dt><dd className="mt-1 text-ink">{data.phone || '—'}</dd></div>
            <div><dt className="text-xs text-muted">Terms accepted</dt><dd className="mt-1 text-ink">{data.termsAcceptedAtUtc ? formatDateTime(data.termsAcceptedAtUtc) : '—'}</dd></div>
            {data.deletedAtUtc && <div><dt className="text-xs text-muted">Deleted</dt><dd className="mt-1 text-ink">{formatDateTime(data.deletedAtUtc)}</dd></div>}
          </dl>

          {editable && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => onEdit({ id: data.id, email: data.email ?? '', fullName: data.fullName, phone: data.phone, credits: data.credits, businesses: data.businesses.length, isAdmin: data.isAdmin, disabled: data.status === 'disabled', createdAtUtc: data.createdAtUtc })}>Edit details</Button>
              {data.status === 'disabled'
                ? <Button size="sm" onClick={() => void act('enable', () => enableAdminAccount(data.id), 'Account re-enabled.')} loading={busy === 'enable'} disabled={busy !== null}>Re-enable account</Button>
                : <Button size="sm" variant="danger" onClick={() => void act('disable', () => disableAdminAccount(data.id), 'Account disabled and signed out everywhere.')} loading={busy === 'disable'} disabled={busy !== null}>Disable account</Button>}
              {!data.emailVerified && <Button size="sm" variant="secondary" onClick={() => void act('verify', () => verifyAdminAccountEmail(data.id), 'Email marked as verified.')} loading={busy === 'verify'} disabled={busy !== null}>Mark email verified</Button>}
              {data.activeSessions > 0 && <Button size="sm" variant="ghost" onClick={() => void act('revoke', () => revokeAdminAccountSessions(data.id), 'Signed out of every device.')} loading={busy === 'revoke'} disabled={busy !== null}>Sign out everywhere</Button>}
            </div>
          )}

          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Businesses</h3>
            {data.businesses.length === 0 ? <p className="text-muted">None.</p> : (
              <ul className="divide-y divide-line">
                {data.businesses.map((b) => (
                  <li key={b.id} className="py-2">
                    <span className="font-semibold text-ink">{b.name}</span> · {b.category}{b.location ? ` · ${b.location}` : ''}
                    <span className="block text-xs text-muted">{[b.website, b.contactEmail, b.contactPhone].filter(Boolean).join(' · ') || 'No contact details'}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Account activity</h3>
            {data.activity.length === 0 ? <p className="text-muted">No activity recorded. Accounts created before activity logging started have none.</p> : (
              <ul className="divide-y divide-line">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                    <span className="text-ink">{activityLabel(a.event)}<span className="ml-1 text-xs text-muted">by {a.actor === 'self' ? 'the user' : a.actor === 'system' ? 'system' : 'an admin'}</span>{a.detail && <span className="block text-xs text-muted">{a.detail}</span>}</span>
                    <span className="text-xs text-muted">{formatDateTime(a.createdAtUtc)}{a.ipAddress ? ` · ${a.ipAddress}` : ''}</span>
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
