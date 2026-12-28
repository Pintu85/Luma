import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, Loader2, Lock, Mail } from 'lucide-react';
import { Toggle } from '@/components/ui/Toggle';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/store/useAppStore';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferences,
  type PreferenceKey,
} from '@/services/notificationsApi';

const CATEGORY_ROWS: Array<{ key: PreferenceKey; label: string; hint: string; emailHint?: string }> = [
  { key: 'socialPublishingEnabled', label: 'Social publishing', hint: 'Posts and Reels published or failed, cancelled schedules, accounts that need reconnecting.', emailHint: 'Failed posts are emailed.' },
  { key: 'aiGenerationEnabled', label: 'AI generation', hint: 'AI images and Reel exports finished or failed, low or used-up credits.' },
  { key: 'paymentEnabled', label: 'Payments', hint: 'Successful and failed payments, credit packs bought.', emailHint: 'Payments are emailed.' },
  { key: 'subscriptionEnabled', label: 'Subscription reminders', hint: 'Plan activated, renewed, cancelled, ending soon or expired.', emailHint: 'Expiry reminders are emailed.' },
  { key: 'integrationEnabled', label: 'Integrations', hint: 'Instagram, Facebook and Shopify connected or disconnected, sign-in and sync problems.' },
];

/** Notification preferences stored on the server for this user. */
export function NotificationSettings() {
  const toast = useAppStore((s) => s.toast);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<PreferenceKey | null>(null);

  const load = () => {
    setError(null);
    fetchNotificationPreferences()
      .then(setPrefs)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Preferences could not be loaded.'));
  };

  useEffect(load, []);

  const change = async (key: PreferenceKey, value: boolean) => {
    if (!prefs) return;
    const previous = prefs;
    setPrefs({ ...prefs, [key]: value });
    setSaving(key);
    try {
      setPrefs(await updateNotificationPreferences({ [key]: value }));
      toast('Notification preferences saved.', 'success');
    } catch (e) {
      setPrefs(previous);
      toast(e instanceof Error ? e.message : 'Preferences could not be saved.', 'error');
    } finally {
      setSaving(null);
    }
  };

  if (error) {
    return (
      <div className="card flex flex-col items-center gap-3 p-8 text-center">
        <AlertTriangle className="h-6 w-6 text-amber-500" />
        <p className="text-sm text-muted">{error}</p>
        <Button variant="secondary" onClick={load}>Try again</Button>
      </div>
    );
  }

  if (!prefs) {
    return (
      <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted" aria-busy="true">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading preferences…
      </div>
    );
  }

  const row = (key: PreferenceKey, label: string, hint: string, disabled = false) => (
    <div key={key} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="text-[13.5px] font-bold text-ink">{label}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{hint}</p>
      </div>
      <div className="flex items-center gap-2">
        {saving === key && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" aria-label="Saving" />}
        <Toggle checked={prefs[key]} onChange={(next) => void change(key, next)} label={label} disabled={disabled || saving !== null} />
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
            <Bell className="h-[18px] w-[18px]" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">How you hear from Luma</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">Saved to your account, so they apply on every device. Changes save straight away.</p>
          </div>
        </div>
        <div className="mt-5 divide-y divide-line">
          {row('inAppEnabled', 'In-app notifications', 'Show notifications in the bell and on the Notifications page, live while Luma is open.')}
          {row(
            'emailEnabled',
            'Email notifications',
            prefs.emailConfigured
              ? 'Email only important events: payments, failed posts and plan expiry reminders. Never every small event.'
              : 'Email is not set up on this Luma server yet, so no notification emails are sent.',
            !prefs.emailConfigured,
          )}
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Categories</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">Turning a category off stops its notifications and emails. Your activity history still records the actions.</p>
        <div className="mt-5 divide-y divide-line">
          {CATEGORY_ROWS.map((r) => row(r.key, r.label, r.emailHint && prefs.emailEnabled && prefs.emailConfigured ? `${r.hint} ${r.emailHint}` : r.hint))}
          <div className="flex items-start justify-between gap-4 py-4 last:pb-0">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                Account & security <Lock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Password and email changes, sign-outs and other security activity are always shown, so you can act if it was not you.
                Security emails come from your account settings.
              </p>
            </div>
            <Toggle checked onChange={() => undefined} label="Account and security notifications are always on" disabled />
          </div>
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-xl border border-line bg-surface2/50 px-3.5 py-3 text-xs leading-relaxed text-muted">
        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Notification emails go to your account email address once it is verified. See everything in{' '}
          <Link to="/notifications" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">Notifications</Link> and{' '}
          <Link to="/activity" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">Activity</Link>.
        </span>
      </p>
    </div>
  );
}
