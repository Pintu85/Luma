import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Loader2, Plus, X } from 'lucide-react';
import type { AdminData } from './AdminLayout';
import { createAdminUser, updateAdminUser } from '@/services/adminApi';
import type { AdminUser, SaveAdminUser } from '@/services/adminApi';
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

export function AdminUsers() {
  const { users, loading, reload } = useOutletContext<AdminData>();
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<{ user: AdminUser | null } | null>(null);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? users.filter((u) => `${u.email} ${u.fullName} ${u.phone ?? ''}`.toLowerCase().includes(q)) : users;
  }, [users, query]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Users</h1>
          <p className="mt-1 text-sm text-muted">{users.length} accounts on the platform.</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, email or phone" aria-label="Search users" className="input w-full sm:w-72" />
          <button type="button" onClick={() => setDialog({ user: null })} className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm">
            <Plus className="h-4 w-4" aria-hidden="true" />Add user
          </button>
        </div>
      </div>
      <section className="card overflow-x-auto p-5">
        {loading && users.length === 0 ? <p className="text-sm text-muted">Loading…</p> : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">Name</th><th className="pb-2 pr-3">Email</th><th className="pb-2 pr-3">Joined</th>
                <th className="pb-2 pr-3 text-right">AI credits</th><th className="pb-2 pr-3 text-right">Businesses</th><th className="pb-2 pr-3">Status</th><th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {list.map((user) => (
                <tr key={user.id} className="border-t border-line">
                  <td className="py-2.5 pr-3 font-semibold text-ink">{user.fullName}{user.isAdmin && <span className="ml-2 rounded-full bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold text-brand-700 dark:text-brand-200">Admin</span>}</td>
                  <td className="py-2.5 pr-3 text-muted">{user.email}{user.phone && <div className="text-[11px]">{user.phone}</div>}</td>
                  <td className="py-2.5 pr-3 text-muted">{formatDateTime(user.createdAtUtc)}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-ink">{user.credits}</td>
                  <td className="py-2.5 pr-3 text-right text-ink">{user.businesses}</td>
                  <td className="py-2.5 pr-3"><span className={cn('text-xs font-bold', user.disabled ? 'text-rose-600' : 'text-emerald-600')}>{user.disabled ? 'Disabled' : 'Active'}</span></td>
                  <td className="py-2.5 text-right"><button type="button" onClick={() => setDialog({ user })} className="text-xs font-bold text-brand-600 hover:underline">Edit</button></td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-muted">No users match.</td></tr>}
            </tbody>
          </table>
        )}
      </section>
      {dialog && <UserDialog key={dialog.user?.id ?? 'new'} user={dialog.user} onClose={() => setDialog(null)} onSaved={reload} />}
    </div>
  );
}
