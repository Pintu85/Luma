import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Mail, Save, Store, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatDateTime, getAccount, requestEmailChange, updateProfile } from '@/services/accountApi';
import type { Account } from '@/services/accountApi';
import { toWebp, uploadImage } from '@/services/mediaApi';
import { readApiSession } from '@/services/authService';
import { cn, isValidEmail } from '@/lib/utils';

const STATUS: Record<Account['status'], { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  unverified: { label: 'Email not verified', tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  disabled: { label: 'Disabled', tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
};

/** The server-backed profile: name, phone, picture, email (with confirmation) and account details. */
export function AccountProfile() {
  const toast = useAppStore((state) => state.toast);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const [account, setAccount] = useState<Account | null>(null);
  const [error, setError] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const apply = (next: Account) => {
    setAccount(next);
    setFullName(next.fullName);
    setPhone(next.phone ?? '');
    // Keep the name in the top bar in step with the server.
    if (settings.profile.fullName !== next.fullName || settings.profile.email !== next.email)
      updateSettings({ profile: { ...settings.profile, fullName: next.fullName, email: next.email } });
  };

  useEffect(() => {
    getAccount().then(apply).catch((err) => setError(err instanceof Error ? err.message : 'Could not load your account.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = account !== null && (fullName.trim() !== account.fullName || phone.trim() !== (account.phone ?? ''));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !dirty) return;
    if (fullName.trim().length < 2) { setFieldError('Enter your full name (at least 2 characters).'); return; }
    if (phone.trim() && !/^\+?[0-9 ()-]{7,20}$/.test(phone.trim())) { setFieldError('Enter a valid phone number or leave it empty.'); return; }
    setFieldError('');
    setSaving(true);
    try {
      apply(await updateProfile({ fullName: fullName.trim(), phone: phone.trim() }));
      toast('Profile saved.', 'success');
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = async (file: File | undefined) => {
    if (!file || uploading) return;
    const session = readApiSession();
    if (!session) return;
    setUploading(true);
    try {
      const url = await uploadImage(session.token, await toWebp(file, 512));
      apply(await updateProfile({ avatarUrl: url }));
      toast('Profile picture updated.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not upload the picture.', 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removeAvatar = async () => {
    try {
      apply(await updateProfile({ avatarUrl: '' }));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not remove the picture.', 'error');
    }
  };

  const changeEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (emailBusy) return;
    if (!isValidEmail(newEmail)) { setEmailNotice({ tone: 'error', text: 'Enter a valid email address.' }); return; }
    if (!emailPassword) { setEmailNotice({ tone: 'error', text: 'Enter your current password.' }); return; }
    setEmailBusy(true);
    try {
      const result = await requestEmailChange(newEmail.trim(), emailPassword);
      setEmailNotice({ tone: 'ok', text: result.message });
      setNewEmail('');
      setEmailPassword('');
      setAccount(await getAccount());
    } catch (err) {
      setEmailNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not start the email change.' });
    } finally {
      setEmailBusy(false);
    }
  };

  if (error) return <div role="alert" className="card p-5 text-sm text-rose-600">{error}</div>;
  if (!account) return <div className="card h-64 animate-pulse p-5" aria-busy="true" />;

  const status = STATUS[account.status];
  const initials = account.fullName.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="space-y-5">
      <form onSubmit={save} noValidate className="card p-5 sm:p-6">
        <div className="flex items-start gap-2.5">
          <UserRound className="mt-0.5 h-5 w-5 text-brand-500" aria-hidden="true" />
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-ink">Profile</h2>
            <p className="text-sm text-muted">Your name and picture appear in the workspace.</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4">
          <div className="relative h-16 w-16 overflow-hidden rounded-full bg-brand-500/15 text-lg font-extrabold text-brand-700 dark:text-brand-200">
            {account.avatarUrl
              ? <img src={account.avatarUrl} alt="" className="h-full w-full object-cover" />
              : <span className="flex h-full w-full items-center justify-center">{initials || '?'}</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="avatar-file" onChange={(e) => void pickAvatar(e.target.files?.[0])} />
            <Button type="button" variant="secondary" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}>
              <Camera className="h-4 w-4" aria-hidden="true" />{account.avatarUrl ? 'Change picture' : 'Add picture'}
            </Button>
            {account.avatarUrl && <Button type="button" variant="ghost" size="sm" onClick={() => void removeAvatar()} disabled={uploading}>Remove</Button>}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="acct-name" className="label">Full name</label>
            <input id="acct-name" value={fullName} maxLength={100} onChange={(e) => { setFullName(e.target.value); setFieldError(''); }} className={cn('input', fieldError && 'input-error')} />
          </div>
          <div>
            <label htmlFor="acct-phone" className="label">Phone <span className="font-normal text-muted">(optional)</span></label>
            <input id="acct-phone" type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setFieldError(''); }} className="input" placeholder="+91 98765 43210" />
          </div>
        </div>
        {fieldError && <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldError}</p>}

        <dl className="mt-5 grid gap-3 rounded-xl bg-surface2 p-4 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-muted">Account status</dt><dd className="mt-1"><span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', status.tone)}>{status.label}</span></dd></div>
          <div><dt className="text-xs text-muted">Member since</dt><dd className="mt-1 font-semibold text-ink">{formatDateTime(account.createdAtUtc)}</dd></div>
          <div><dt className="text-xs text-muted">Last sign-in</dt><dd className="mt-1 font-semibold text-ink">{formatDateTime(account.lastLoginAtUtc)}</dd></div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {dirty && <span className="mr-auto text-xs font-medium text-amber-600 dark:text-amber-400">You have unsaved changes.</span>}
          <Button type="submit" disabled={!dirty} loading={saving}><Save className="h-4 w-4" aria-hidden="true" />Save profile</Button>
        </div>
      </form>

      <form onSubmit={changeEmail} noValidate className="card p-5 sm:p-6">
        <div className="flex items-start gap-2.5">
          <Mail className="mt-0.5 h-5 w-5 text-brand-500" aria-hidden="true" />
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-ink">Email address</h2>
            <p className="text-sm text-muted">You sign in with <span className="font-semibold text-ink">{account.email}</span>. A new address must be confirmed from its inbox before it replaces this one.</p>
          </div>
        </div>
        {account.pendingEmail && (
          <p className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">Waiting for confirmation from <span className="font-semibold">{account.pendingEmail}</span>.</p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="acct-new-email" className="label">New email</label>
            <input id="acct-new-email" type="email" autoComplete="email" value={newEmail} onChange={(e) => { setNewEmail(e.target.value); setEmailNotice(null); }} className="input" />
          </div>
          <div>
            <label htmlFor="acct-email-password" className="label">Current password</label>
            <input id="acct-email-password" type="password" autoComplete="current-password" value={emailPassword} onChange={(e) => { setEmailPassword(e.target.value); setEmailNotice(null); }} className="input" />
          </div>
        </div>
        {emailNotice && (
          <p role={emailNotice.tone === 'error' ? 'alert' : 'status'} className={cn('mt-3 text-sm', emailNotice.tone === 'error' ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300')}>{emailNotice.text}</p>
        )}
        <div className="mt-5 flex justify-end border-t border-line pt-4">
          <Button type="submit" variant="secondary" loading={emailBusy}>Send confirmation link</Button>
        </div>
      </form>

      <div className="card flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
        <div className="flex items-start gap-2.5">
          <Store className="mt-0.5 h-5 w-5 text-brand-500" aria-hidden="true" />
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-ink">Business details</h2>
            <p className="text-sm text-muted">Name, category, website, description, contact details and logo for your {account.businesses === 1 ? 'business' : `${account.businesses} businesses`}.</p>
          </div>
        </div>
        <Link to="/business" className="btn btn-secondary h-10 px-4">Manage businesses</Link>
      </div>
    </div>
  );
}
