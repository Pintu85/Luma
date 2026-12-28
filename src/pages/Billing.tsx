import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, CreditCard, Mail, Receipt, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { getEmailStatus, sendTestEmail } from '@/services/emailApi';
import { createPaymentOrder, getPaymentPlans, getPaymentStatus, verifyPayment } from '@/services/paymentApi';
import type { CreditPlan, PaymentStatus } from '@/services/paymentApi';
import { openRazorpayCheckout } from '@/services/razorpayCheckout';
import {
  cancelSubscription,
  formatDate,
  formatMoney,
  getCreditSummary,
  getCurrentSubscription,
  getPaymentHistory,
  getPlans,
  renewSubscription,
  startSubscriptionCheckout,
  verifySubscription,
} from '@/services/subscriptionApi';
import type { BillingCycle, CheckoutSession, CreditSummary, CurrentSubscription, FeatureLabel, Paged, PaymentRecord, Plan } from '@/services/subscriptionApi';
import { cn } from '@/lib/utils';

const STATUS_LABEL: Record<string, string> = {
  Free: 'Free plan',
  Pending: 'Waiting for payment',
  Active: 'Active',
  Cancelled: 'Cancelled — ends at period end',
  Expired: 'Expired',
  PaymentFailed: 'Payment failed',
};

const STATUS_TONE: Record<string, string> = {
  Free: 'bg-surface2 text-muted',
  Pending: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  Cancelled: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Expired: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  PaymentFailed: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const PAYMENT_STATUS: Record<string, string> = {
  paid: 'Paid',
  refunded: 'Refunded',
  partially_refunded: 'Partly refunded',
  failed: 'Failed',
  pending: 'Pending',
  created: 'Started',
};

function ledgerLabel(reason: string): string {
  if (reason.startsWith('generation:')) return `AI: ${reason.slice('generation:'.length).replace(/[-_]/g, ' ')}`;
  switch (reason) {
    case 'purchase': return 'Credit pack';
    case 'subscription': return 'Plan credits';
    case 'plan_monthly': return 'Free monthly credits';
    case 'refund': return 'Refund adjustment';
    case 'initial': return 'Starting credits';
    case 'admin': case 'admin_adjustment': return 'Adjusted by support';
    default: return reason.replace(/[-_:]/g, ' ');
  }
}

/** Monthly-equivalent price, for labelling a plan as an upgrade or downgrade. The server makes the real decision. */
function monthlyEquivalent(amount: number | null, cycle: BillingCycle): number {
  if (amount == null) return 0;
  return cycle === 'yearly' ? amount / 12 : amount;
}

function Alert({ tone, children }: { tone: 'error' | 'warning' | 'info' | 'success'; children: React.ReactNode }) {
  const styles = {
    error: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
    warning: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
    info: 'border-line bg-surface2 text-ink',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
  }[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={cn('mb-5 rounded-2xl border px-4 py-3 text-sm', styles)}>{children}</div>;
}

function SectionTitle({ icon: Icon, children }: { icon: typeof CreditCard; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">
      <Icon className="h-4 w-4" aria-hidden="true" />{children}
    </div>
  );
}

export function Billing() {
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const profile = useAppStore((state) => state.settings.profile);
  const setAiCredits = useAppStore((state) => state.setAiCredits);
  const toast = useAppStore((state) => state.toast);
  const apiMode = authMode === 'api';

  const [current, setCurrent] = useState<CurrentSubscription | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [features, setFeatures] = useState<FeatureLabel[]>([]);
  const [credits, setCredits] = useState<CreditSummary | null>(null);
  const [payments, setPayments] = useState<Paged<PaymentRecord> | null>(null);
  const [packs, setPacks] = useState<CreditPlan[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | null>(null);
  const [emailStatus, setEmailStatus] = useState<{ configured: boolean } | null>(null);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);
  /** The single action in progress (a plan code, a pack id, 'cancel', 'renew'). Locks every billing button. */
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [creditPage, setCreditPage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const cycleSet = useRef(false);

  const load = useCallback(async () => {
    if (!apiMode) return;
    setError('');
    try {
      const [cur, planList, creditSummary, paymentList, status] = await Promise.all([
        getCurrentSubscription(),
        getPlans(),
        getCreditSummary(creditPage),
        getPaymentHistory(paymentPage),
        getPaymentStatus(),
      ]);
      setCurrent(cur);
      setPlans(planList.plans);
      setFeatures(planList.features);
      setCredits(creditSummary);
      setPayments(paymentList);
      setPaymentStatus(status);
      setAiCredits(cur.credits.balance);
      if (!cycleSet.current && cur.subscription) setCycle(cur.subscription.billingCycle);
      cycleSet.current = true;
      // Packs and email status are secondary; their failure should not hide the plan.
      getPaymentPlans().then((p) => setPacks(p.plans)).catch(() => setPacks([]));
      getEmailStatus().then(setEmailStatus).catch(() => setEmailStatus(null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load billing.');
    } finally {
      setLoading(false);
    }
  }, [apiMode, creditPage, paymentPage, setAiCredits]);

  useEffect(() => {
    if (!apiMode) {
      setLoading(false);
      setError('Billing needs the Luma API. Sign in with the server.');
      return;
    }
    void load();
  }, [apiMode, load]);

  const paymentsReady = Boolean(current?.paymentsConfigured);
  const featureLabel = useMemo(() => new Map(features.map((f) => [f.key, f.label])), [features]);
  const sub = current?.subscription ?? null;
  const currentPlan = current?.plan ?? null;

  const runSubscriptionCheckout = async (session: CheckoutSession) => {
    const result = await openRazorpayCheckout({
      keyId: session.keyId,
      subscriptionId: session.providerSubscriptionId,
      name: 'Luma',
      description: `${session.planName} (${session.billingCycle})`,
      prefill: { name: profile?.fullName, email: profile?.email },
    });
    if (result.kind === 'dismissed') {
      setNotice({ tone: 'info', text: 'Checkout was closed. Your plan was not changed.' });
      return;
    }
    if (result.kind === 'failed') {
      setNotice({ tone: 'error', text: result.message });
      return;
    }
    // Checkout's success is only a hint. The server checks the signature and asks Razorpay.
    const verified = await verifySubscription(session.subscriptionId, result.paymentId, result.signature);
    setNotice({ tone: verified.active || verified.scheduled ? 'success' : 'info', text: verified.message });
    if (verified.pending) window.setTimeout(() => void load(), 6000);
  };

  const choosePlan = async (plan: Plan) => {
    if (busy) return;
    setBusy(plan.code);
    setNotice(null);
    try {
      const session = await startSubscriptionCheckout(plan.code, cycle);
      await runSubscriptionCheckout(session);
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not start the checkout.' });
    } finally {
      setBusy(null);
      void load();
    }
  };

  const renew = async () => {
    if (busy) return;
    setBusy('renew');
    setNotice(null);
    try {
      await runSubscriptionCheckout(await renewSubscription());
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not renew the plan.' });
    } finally {
      setBusy(null);
      void load();
    }
  };

  const cancel = async () => {
    if (busy) return;
    setBusy('cancel');
    try {
      const result = await cancelSubscription();
      setNotice({ tone: 'success', text: result.message });
      setConfirmCancel(false);
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not cancel the plan.' });
    } finally {
      setBusy(null);
      void load();
    }
  };

  const buyPack = async (pack: CreditPlan) => {
    if (busy) return;
    setBusy(`pack:${pack.id}`);
    setNotice(null);
    try {
      const order = await createPaymentOrder(pack.id);
      const result = await openRazorpayCheckout({
        keyId: order.keyId,
        orderId: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'Luma',
        description: `${pack.name}: ${order.credits} credits`,
        prefill: { name: profile?.fullName, email: profile?.email },
      });
      if (result.kind === 'dismissed') {
        setNotice({ tone: 'info', text: 'Checkout was closed. No credits were bought.' });
      } else if (result.kind === 'failed') {
        setNotice({ tone: 'error', text: result.message });
      } else {
        const verified = await verifyPayment(order.orderId, result.paymentId, result.signature);
        if (verified.pending) setNotice({ tone: 'info', text: verified.message ?? 'Payment authorised. Credits are added once Razorpay captures it.' });
        else if (verified.alreadyProcessed) setNotice({ tone: 'info', text: 'This payment was already credited.' });
        else setNotice({ tone: 'success', text: `${verified.creditsAdded ?? order.credits} credits added.` });
        if (typeof verified.credits === 'number') setAiCredits(verified.credits);
      }
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not complete the purchase.' });
    } finally {
      setBusy(null);
      void load();
    }
  };

  const handleTestEmail = async () => {
    if (dataMode === 'demo') {
      toast('Switch to Real data before sending test emails.', 'info');
      return;
    }
    setSendingEmail(true);
    try {
      const result = await sendTestEmail();
      toast(`Test email sent to ${result.to}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send test email.', 'error');
    } finally {
      setSendingEmail(false);
    }
  };

  const planAction = (plan: Plan): { label: string; disabled: boolean } => {
    if (plan.isFree) return { label: currentPlan?.isFree ? 'Current plan' : 'Included', disabled: true };
    const price = cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    if (price == null) return { label: `No ${cycle} option`, disabled: true };
    const onThis = sub && currentPlan?.code === plan.code && sub.billingCycle === cycle;
    if (onThis && sub!.status === 'Cancelled') return { label: 'Keep this plan', disabled: false };
    if (onThis && sub!.status !== 'PaymentFailed') return { label: 'Current plan', disabled: true };
    if (current?.scheduledChange?.planCode === plan.code) return { label: 'Scheduled', disabled: true };
    if (!sub) return { label: `Choose ${plan.name}`, disabled: false };
    return monthlyEquivalent(price, cycle) > monthlyEquivalent(sub.amount, sub.billingCycle)
      ? { label: `Upgrade to ${plan.name}`, disabled: false }
      : { label: `Switch to ${plan.name}`, disabled: false };
  };

  const usedPct = credits && credits.allocatedThisPeriod > 0
    ? Math.min(100, Math.round((credits.usedThisPeriod / credits.allocatedThisPeriod) * 100))
    : 0;
  const hasYearly = plans.some((p) => !p.isFree && p.yearlyPrice != null);
  const paidPlans = plans.filter((p) => !p.isFree);

  return (
    <div>
      <PageHeader eyebrow="Billing" icon={CreditCard} title="Billing and subscription" description="Your plan, credits and payments. Prices and credits are set by Luma and checked on the server." />

      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {current && !paymentsReady && (
        <Alert tone="info">Online payments are not switched on yet. You can keep using your current plan and credits.</Alert>
      )}
      {sub?.status === 'PaymentFailed' && (
        <Alert tone="warning">
          <span className="font-semibold">Your last renewal payment failed.</span> {sub.failureReason ?? ''} You keep your plan until {formatDate(sub.accessEndsAt)} — renew to continue.
        </Alert>
      )}
      {current?.lastSubscription && current.status === 'Free' && (
        <Alert tone="info">
          Your {current.lastSubscription.planName} plan {current.lastSubscription.status === 'Expired' ? 'expired' : 'ended'} on {formatDate(current.lastSubscription.endedAt)}. Your unused credits are still here.
        </Alert>
      )}

      {loading && !current ? (
        <div className="grid gap-5 lg:grid-cols-2" aria-busy="true">
          {[0, 1].map((i) => <div key={i} className="card h-48 animate-pulse p-5" />)}
        </div>
      ) : current && currentPlan && (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-5" aria-labelledby="current-plan">
              <SectionTitle icon={Sparkles}>Current plan</SectionTitle>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <h2 id="current-plan" className="text-2xl font-extrabold text-ink">{currentPlan.name}</h2>
                <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', STATUS_TONE[current.status] ?? STATUS_TONE.Free)}>
                  {STATUS_LABEL[current.status] ?? current.status}
                </span>
              </div>
              {sub ? (
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-muted">Price</dt><dd className="font-semibold text-ink">{formatMoney(sub.amount, sub.currency)} / {sub.billingCycle === 'yearly' ? 'year' : 'month'}</dd></div>
                  <div><dt className="text-muted">Credits each month</dt><dd className="font-semibold text-ink">{sub.monthlyCredits}</dd></div>
                  <div><dt className="text-muted">Current period</dt><dd className="font-semibold text-ink">{formatDate(sub.currentPeriodStart)} – {formatDate(sub.currentPeriodEnd)}</dd></div>
                  <div>
                    <dt className="text-muted">{sub.cancelAtPeriodEnd ? 'Plan ends' : 'Next billing'}</dt>
                    <dd className="font-semibold text-ink">{sub.cancelAtPeriodEnd ? formatDate(sub.accessEndsAt) : formatDate(sub.nextBillingAt)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  {currentPlan.monthlyCredits > 0 ? `${currentPlan.monthlyCredits} free credits each month.` : 'Use your credits, or choose a plan for monthly credits.'}
                </p>
              )}
              <p className="mt-3 text-xs text-muted">Up to {currentPlan.maxBusinesses} businesses and {currentPlan.maxSocialAccounts} connected social accounts.</p>
              {current.scheduledChange && (
                <p className="mt-3 rounded-xl bg-surface2 px-3 py-2 text-sm text-ink">
                  Switching to <span className="font-semibold">{current.scheduledChange.planName}</span> ({current.scheduledChange.billingCycle}) on {formatDate(current.scheduledChange.startsAt)}.
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                {(sub?.status === 'PaymentFailed' || (sub?.status === 'Cancelled' && !current.scheduledChange) || (!sub && current.lastSubscription)) && (
                  <Button onClick={() => void renew()} loading={busy === 'renew'} disabled={!paymentsReady || (busy !== null && busy !== 'renew')}>
                    Renew plan
                  </Button>
                )}
                {((sub && !sub.cancelAtPeriodEnd) || current.scheduledChange) && (
                  <Button variant="secondary" onClick={() => setConfirmCancel(true)} disabled={busy !== null}>
                    {sub && !sub.cancelAtPeriodEnd ? 'Cancel plan' : 'Cancel scheduled change'}
                  </Button>
                )}
              </div>
            </section>

            <section className="card p-5" aria-labelledby="credit-usage">
              <SectionTitle icon={Wallet}>Credits</SectionTitle>
              <p id="credit-usage" className="mt-3 text-3xl font-extrabold text-ink">{current.credits.balance}<span className="ml-2 text-sm font-semibold text-muted">credits left</span></p>
              {credits && (
                <>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={usedPct} aria-valuemin={0} aria-valuemax={100} aria-label="Credits used this period">
                    <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${usedPct}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Since {formatDate(credits.periodStart)}: {credits.usedThisPeriod} used, {credits.allocatedThisPeriod} added. Unused credits roll over.
                  </p>
                </>
              )}
              {packs.length > 0 && paymentsReady && (
                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Top up</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {packs.map((pack) => (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => void buyPack(pack)}
                        disabled={busy !== null}
                        aria-busy={busy === `pack:${pack.id}` || undefined}
                        className="rounded-xl border border-line px-3 py-2 text-left transition hover:border-brand-300 disabled:opacity-50"
                      >
                        <span className="block text-sm font-bold text-ink">{pack.credits} credits</span>
                        <span className="block text-xs text-muted">{busy === `pack:${pack.id}` ? 'Opening checkout…' : formatMoney(pack.amount, paymentStatus?.currency)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="mt-8" aria-labelledby="plans">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="plans" className="text-lg font-extrabold text-ink">Plans</h2>
              {hasYearly && (
                <div className="inline-flex rounded-xl border border-line p-1" role="group" aria-label="Billing cycle">
                  {(['monthly', 'yearly'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCycle(c)}
                      aria-pressed={cycle === c}
                      className={cn('rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition', cycle === c ? 'bg-brand-500 text-white' : 'text-muted hover:text-ink')}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {paidPlans.length === 0 ? (
              <EmptyState icon={Sparkles} className="mt-4" title="No paid plans yet" description="Paid plans will appear here once they are available. Your free plan and credits keep working." />
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {plans.map((plan) => {
                  const price = plan.isFree ? 0 : cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
                  const action = planAction(plan);
                  const isCurrent = currentPlan.code === plan.code;
                  return (
                    <article key={plan.code} className={cn('card flex flex-col p-5', isCurrent && 'ring-2 ring-brand-500')}>
                      <h3 className="text-base font-extrabold text-ink">{plan.name}</h3>
                      {plan.description && <p className="mt-1 text-xs text-muted">{plan.description}</p>}
                      <p className="mt-3 text-2xl font-extrabold text-ink">
                        {plan.isFree ? 'Free' : formatMoney(price, plan.currency)}
                        {!plan.isFree && price != null && <span className="text-sm font-semibold text-muted"> / {cycle === 'yearly' ? 'year' : 'month'}</span>}
                      </p>
                      <ul className="mt-4 flex-1 space-y-1.5 text-sm text-ink">
                        <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />{plan.monthlyCredits} credits / month</li>
                        <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />{plan.maxBusinesses} businesses, {plan.maxSocialAccounts} social accounts</li>
                        {plan.features.map((f) => (
                          <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />{featureLabel.get(f) ?? f}</li>
                        ))}
                        {plan.highlights.map((h) => (
                          <li key={h} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />{h}</li>
                        ))}
                      </ul>
                      <Button
                        className="mt-5 w-full"
                        variant={action.disabled ? 'secondary' : 'primary'}
                        onClick={() => void choosePlan(plan)}
                        loading={busy === plan.code}
                        disabled={action.disabled || !paymentsReady || (busy !== null && busy !== plan.code)}
                      >
                        {busy === plan.code ? 'Opening checkout…' : action.label}
                      </Button>
                    </article>
                  );
                })}
              </div>
            )}
            <p className="mt-3 text-xs text-muted">
              Upgrades start right away at the full price of the new plan. Switching to a cheaper plan takes effect when your current period ends. Unused credits always roll over.
            </p>
          </section>

          <section className="card mt-8 p-5" aria-labelledby="payments">
            <SectionTitle icon={Receipt}>Payment history</SectionTitle>
            <h2 id="payments" className="sr-only">Payment history</h2>
            {!payments || payments.items.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No payments yet.</p>
            ) : (
              <>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-muted">
                      <tr><th className="py-2 pr-4 font-semibold">Date</th><th className="py-2 pr-4 font-semibold">Description</th><th className="py-2 pr-4 font-semibold">Amount</th><th className="py-2 pr-4 font-semibold">Credits</th><th className="py-2 pr-4 font-semibold">Status</th><th className="py-2 font-semibold">Payment id</th></tr>
                    </thead>
                    <tbody>
                      {payments.items.map((p) => (
                        <tr key={p.id} className="border-t border-line">
                          <td className="py-2 pr-4 text-ink">{formatDate(p.date)}</td>
                          <td className="py-2 pr-4 text-ink">{p.description || (p.kind === 'subscription' ? 'Subscription' : 'Credit pack')}</td>
                          <td className="py-2 pr-4 text-ink">
                            {formatMoney(p.amount, p.currency)}
                            {p.amountRefunded > 0 && <span className="block text-xs text-muted">{formatMoney(p.amountRefunded, p.currency)} refunded</span>}
                          </td>
                          <td className="py-2 pr-4 text-ink">{p.credits}</td>
                          <td className="py-2 pr-4 text-ink">{PAYMENT_STATUS[p.status] ?? p.status}</td>
                          <td className="py-2 font-mono text-xs text-muted">{p.paymentId}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager page={payments.page} pageSize={payments.pageSize} total={payments.total} onPage={setPaymentPage} />
                <p className="mt-2 text-xs text-muted">Razorpay emails a receipt for each payment.</p>
              </>
            )}
          </section>

          <section className="card mt-5 p-5" aria-labelledby="credit-history">
            <SectionTitle icon={Wallet}>Credit history</SectionTitle>
            <h2 id="credit-history" className="sr-only">Credit history</h2>
            {!credits || credits.entries.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No credit activity yet.</p>
            ) : (
              <>
                <ul className="mt-3 divide-y divide-line text-sm">
                  {credits.entries.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-ink">{ledgerLabel(e.reason)}<span className="ml-2 text-xs text-muted">{formatDate(e.createdAt)}</span></span>
                      <span className={cn('font-semibold', e.delta >= 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-ink')}>
                        {e.delta >= 0 ? `+${e.delta}` : e.delta}
                        <span className="ml-2 text-xs font-normal text-muted">= {e.balanceAfter}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <Pager page={credits.page} pageSize={credits.pageSize} total={credits.total} onPage={setCreditPage} />
              </>
            )}
          </section>
        </>
      )}

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <SectionTitle icon={Mail}>Email (Resend)</SectionTitle>
          <div className="mt-3 text-sm text-ink">Status: {emailStatus?.configured ? 'Configured' : 'Not configured'}</div>
          <p className="mt-2 text-xs text-muted">Add RESEND_API_KEY and RESEND_FROM_EMAIL to enable transactional email.</p>
          <div className="mt-4">
            <Button onClick={handleTestEmail} disabled={!emailStatus?.configured} loading={sendingEmail}>
              {sendingEmail ? 'Sending…' : 'Send test email'}
            </Button>
          </div>
        </section>
        <section className="card p-5">
          <SectionTitle icon={ShieldCheck}>Payment (Razorpay)</SectionTitle>
          <div className="mt-3 text-sm text-ink">Status: {paymentStatus?.configured ? 'Configured' : 'Not configured'}</div>
          <div className="mt-1 text-sm text-ink">Mode: {paymentStatus?.testMode ? 'Test mode' : 'Live/unknown'}</div>
          {paymentStatus?.configured && !paymentStatus.testMode && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />Live keys: payments are real.</p>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => void cancel()}
        loading={busy === 'cancel'}
        tone="danger"
        title={sub && !sub.cancelAtPeriodEnd ? 'Cancel your plan?' : 'Cancel the scheduled change?'}
        description={
          sub && !sub.cancelAtPeriodEnd
            ? `Your plan will not renew. You keep it, and all your credits, until ${formatDate(sub.accessEndsAt)}. After that you move to the free plan.`
            : 'Your current plan stays as it is and the scheduled plan will not start.'
        }
        confirmLabel={sub && !sub.cancelAtPeriodEnd ? 'Cancel plan' : 'Cancel change'}
        cancelLabel="Keep it"
      />
    </div>
  );
}

function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-xs">
      <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="text-muted">Page {page} of {pages}</span>
      <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  );
}
