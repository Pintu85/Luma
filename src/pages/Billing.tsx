import { useEffect, useState } from 'react';
import { CreditCard, Mail, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/store/useAppStore';
import { getEmailStatus, sendTestEmail } from '@/services/emailApi';
import { getPaymentStatus } from '@/services/paymentApi';

export function Billing() {
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const apiMode = authMode === 'api';
  const toast = useAppStore((state) => state.toast);
  const [emailStatus, setEmailStatus] = useState<{ configured: boolean } | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<{ configured: boolean; testMode: boolean; keyId: string | null; currency: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!apiMode) {
      setError('Billing needs the Luma API. Sign in with the server.');
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([getEmailStatus(), getPaymentStatus()])
      .then(([e, p]) => {
        if (cancelled) return;
        setEmailStatus(e);
        setPaymentStatus(p);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load billing status.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  const handleTestEmail = async () => {
    if (dataMode === 'demo') {
      toast('Switch to Real data before sending test emails.', 'info');
      return;
    }
    setSending(true);
    try {
      const result = await sendTestEmail();
      toast(`Test email sent to ${result.to}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send test email.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Billing" icon={CreditCard} title="Billing and email" description="Email delivery and payment test mode status." />

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && <p className="text-sm text-muted">Loading…</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">
            <Mail className="h-4 w-4" aria-hidden="true" />
            Email (Resend)
          </div>
          <div className="mt-3 text-sm text-ink">
            Status: {emailStatus?.configured ? 'Configured' : 'Not configured'}
          </div>
          <p className="mt-2 text-xs text-muted">
            Add RESEND_API_KEY and RESEND_FROM_EMAIL to enable transactional email.
          </p>
          <div className="mt-4">
            <Button onClick={handleTestEmail} disabled={!emailStatus?.configured} loading={sending}>
              {sending ? 'Sending…' : 'Send test email'}
            </Button>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Payment (Razorpay)
          </div>
          <div className="mt-3 text-sm text-ink">
            Status: {paymentStatus?.configured ? 'Configured' : 'Not configured'}
          </div>
          <div className="mt-1 text-sm text-ink">
            Mode: {paymentStatus?.testMode ? 'Test mode' : 'Live/unknown'}
          </div>
          {paymentStatus?.keyId && (
            <div className="mt-1 text-xs text-muted">Key: {paymentStatus.keyId}</div>
          )}
          <p className="mt-2 text-xs text-muted">
            Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable payment test mode.
          </p>
        </section>
      </div>
    </div>
  );
}