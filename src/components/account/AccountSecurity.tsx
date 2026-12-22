import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { KeyRound, LogOut, MonitorSmartphone, ShieldAlert, History } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { PasswordRules, passwordChecks } from '@/components/ui/PasswordRules';
import { useAppStore } from '@/store/useAppStore';
import {
  activityLabel,
  changePassword,
  deleteAccount,
  describeDevice,
  formatDateTime,
  getActivity,
  getSessions,
  logoutEverywhere,
  revokeSession,
} from '@/services/accountApi';
import type { AccountActivity, AccountSession } from '@/services/accountApi';
import { clearApiSession } from '@/services/authService';
import { cn } from '@/lib/utils';

function Card({ icon: Icon, title, description, children, tone }: { icon: typeof KeyRound; title: string; description: string; children: React.ReactNode; tone?: 'danger' }) {
  return (
    <section className={cn('card p-5 sm:p-6', tone === 'danger' && 'border-rose-200 dark:border-rose-500/30')}>
      <div className="flex items-start gap-2.5">
        <Icon className={cn('mt-0.5 h-5 w-5', tone === 'danger' ? 'text-rose-500' : 'text-brand-500')} aria-hidden="true" />
        <div>
          <h2 className="text-[16px] font-bold tracking-tight text-ink">{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Password, signed-in devices, recent account activity and account deletion. */
export function AccountSecurity() {
  const toast = useAppStore((state) => state.toast);
  const logout = useAppStore((state) => state.logout);

  // Change password
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const checks = useMemo(() => passwordChecks(next), [next]);

  // Sessions and activity
  const [sessions, setSessions] = useState<AccountSession[] | null>(null);
  const [activity, setActivity] = useState<AccountActivity[] | null>(null);
  const [listError, setListError] = useState('');
  const [busySession, setBusySession] = useState<string | null>(null);
  const [everywhereBusy, setEverywhereBusy] = useState(false);

  // Deletion
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([getSessions(), getActivity()]);
      setSessions(s);
      setActivity(a);
      setListError('');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load your sessions.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (pwBusy) return;
    if (!current) { setPwError('Enter your current password.'); return; }
    if (checks.some((c) => !c.ok)) { setPwError('Choose a new password that meets all the rules.'); return; }
    if (next !== confirm) { setPwError("The two new passwords don't match."); return; }
    setPwError('');
    setPwBusy(true);
    try {
      const result = await changePassword(current, next, confirm);
      toast(result.message, 'success');
      setCurrent(''); setNext(''); setConfirm('');
      void load();
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change your password.');
    } finally {
      setPwBusy(false);
    }
  };

  const signOutDevice = async (session: AccountSession) => {
    if (busySession) return;
    setBusySession(session.id);
    try {
      await revokeSession(session.id);
      if (session.current) { logout(); return; }
      toast('That device was signed out.', 'success');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not sign out that device.', 'error');
    } finally {
      setBusySession(null);
    }
  };

  const signOutEverywhere = async () => {
    if (everywhereBusy) return;
    setEverywhereBusy(true);
    try {
      await logoutEverywhere();
      logout();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not sign out everywhere.', 'error');
      setEverywhereBusy(false);
    }
  };

  const submitDelete = async (event: FormEvent) => {
    event.preventDefault();
    if (deleteBusy) return;
    if (deleteConfirm !== 'DELETE') { setDeleteError('Type DELETE in capitals to confirm.'); return; }
    if (!deletePassword) { setDeleteError('Enter your password.'); return; }
    setDeleteError('');
    setDeleteBusy(true);
    try {
      await deleteAccount(deletePassword, deleteConfirm);
      clearApiSession();
      logout();
      toast('Your account has been deleted.', 'success');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Your account could not be deleted.');
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card icon={KeyRound} title="Password" description="Changing your password signs out your other devices.">
        <form onSubmit={submitPassword} noValidate className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="sec-current" className="label">Current password</label>
            <input id="sec-current" type="password" autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); setPwError(''); }} className="input" />
          </div>
          <div>
            <label htmlFor="sec-new" className="label">New password</label>
            <input id="sec-new" type="password" autoComplete="new-password" value={next} onChange={(e) => { setNext(e.target.value); setPwError(''); }} className="input" />
            <PasswordRules password={next} />
          </div>
          <div>
            <label htmlFor="sec-confirm" className="label">Confirm new password</label>
            <input id="sec-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => { setConfirm(e.target.value); setPwError(''); }} className="input" />
          </div>
          {pwError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400 sm:col-span-3">{pwError}</p>}
          <div className="flex justify-end sm:col-span-3">
            <Button type="submit" loading={pwBusy}>Change password</Button>
          </div>
        </form>
      </Card>

      <Card icon={MonitorSmartphone} title="Signed-in devices" description="Sign out any device you don't recognise.">
        {listError && <p role="alert" className="mb-3 text-sm text-rose-600">{listError}</p>}
        {!sessions ? <p className="text-sm text-muted">Loading…</p> : sessions.length === 0 ? <p className="text-sm text-muted">No active sessions.</p> : (
          <ul className="divide-y divide-line">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink">{describeDevice(s.userAgent)}{s.current && <span className="ml-2 rounded-full bg-brand-500/10 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:text-brand-200">This device</span>}</p>
                  <p className="text-xs text-muted">Last active {formatDateTime(s.lastUsedAtUtc)} · signed in {formatDateTime(s.createdAtUtc)}{s.ipAddress ? ` · ${s.ipAddress}` : ''}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => void signOutDevice(s)} loading={busySession === s.id} disabled={busySession !== null && busySession !== s.id}>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />Sign out
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex justify-end border-t border-line pt-4">
          <Button variant="secondary" onClick={() => void signOutEverywhere()} loading={everywhereBusy}>Sign out everywhere</Button>
        </div>
      </Card>

      <Card icon={History} title="Recent activity" description="Sign-ins and changes to your account.">
        {!activity ? <p className="text-sm text-muted">Loading…</p> : activity.length === 0 ? <p className="text-sm text-muted">No activity recorded yet.</p> : (
          <ul className="divide-y divide-line text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-2">
                <span className="text-ink">{activityLabel(a.event)}{a.actor !== 'you' && <span className="ml-1 text-xs text-muted">({a.actor})</span>}</span>
                <span className="text-xs text-muted">{formatDateTime(a.createdAtUtc)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card icon={ShieldAlert} title="Delete account" description="Permanently delete your Luma account." tone="danger">
        <Button variant="danger" onClick={() => { setDeleteOpen(true); setDeleteError(''); }}>Delete my account…</Button>
      </Card>

      <Modal
        open={deleteOpen}
        onClose={() => { if (!deleteBusy) setDeleteOpen(false); }}
        title="Delete your account?"
        description="This can't be undone."
        footer={<>
          <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleteBusy}>Keep my account</Button>
          <Button variant="danger" type="submit" form="delete-account-form" loading={deleteBusy}>Delete account</Button>
        </>}
      >
        <form id="delete-account-form" onSubmit={submitDelete} noValidate className="space-y-4 text-sm">
          <div className="rounded-xl bg-surface2 p-4 text-ink">
            <p className="font-semibold">Deleted straight away</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">
              <li>Your businesses, products, posts, Reels and scheduled content.</li>
              <li>Every file in your Media Library.</li>
              <li>Connections to Instagram, Facebook and Shopify, and their access tokens in Luma.</li>
              <li>Your profile, sign-in details and every signed-in device.</li>
              <li>Any remaining credits.</li>
            </ul>
            <p className="mt-3 font-semibold">Cancelled</p>
            <p className="text-muted">An active paid plan is cancelled with Razorpay immediately. The rest of the paid period is not refunded.</p>
            <p className="mt-3 font-semibold">Kept</p>
            <p className="text-muted">Payment, subscription, credit and security records, without your name or email, as required for accounting and fraud prevention. Images uploaded outside the Media Library (logos, product photos, older clips) may stay in storage until it is cleaned up.</p>
          </div>
          <div>
            <label htmlFor="del-password" className="label">Your password</label>
            <input id="del-password" type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => { setDeletePassword(e.target.value); setDeleteError(''); }} className="input w-full" />
          </div>
          <div>
            <label htmlFor="del-confirm" className="label">Type DELETE to confirm</label>
            <input id="del-confirm" value={deleteConfirm} onChange={(e) => { setDeleteConfirm(e.target.value); setDeleteError(''); }} className="input w-full font-mono" autoComplete="off" />
          </div>
          {deleteError && <p role="alert" className="text-rose-600 dark:text-rose-400">{deleteError}</p>}
        </form>
      </Modal>
    </div>
  );
}
