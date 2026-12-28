import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

/** Prices are in the smallest currency unit (paise for INR). Everything here is set on the server. */
export interface Plan {
  id: string;
  code: string;
  name: string;
  description: string;
  isFree: boolean;
  isActive: boolean;
  sortOrder: number;
  currency: string;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  monthlyCredits: number;
  maxBusinesses: number;
  maxSocialAccounts: number;
  /** Meta ad accounts a user may connect. */
  maxAdAccounts?: number;
  /** Media Library storage in MB; 0 means no limit. */
  storageLimitMb?: number;
  features: string[];
  highlights: string[];
}

export interface FeatureLabel {
  key: string;
  label: string;
}

export type SubscriptionStatus = 'Free' | 'Pending' | 'Active' | 'Cancelled' | 'Expired' | 'PaymentFailed';
export type BillingCycle = 'monthly' | 'yearly';

export interface SubscriptionInfo {
  id: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  monthlyCredits: number;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  nextBillingAt: string | null;
  accessEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  failureReason: string | null;
  activatedAt: string | null;
}

export interface CurrentSubscription {
  status: SubscriptionStatus;
  plan: Plan;
  subscription: SubscriptionInfo | null;
  scheduledChange: { id: string; planCode: string; planName: string; billingCycle: BillingCycle; kind: string; startsAt: string | null } | null;
  lastSubscription: { planName: string; status: SubscriptionStatus; endedAt: string | null; failureReason: string | null } | null;
  credits: { balance: number; monthlyAllowance: number };
  paymentsConfigured: boolean;
}

export interface CheckoutSession {
  subscriptionId: string;
  providerSubscriptionId: string;
  keyId: string;
  planCode: string;
  planName: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  changeKind: 'new' | 'upgrade' | 'downgrade' | 'renewal';
  startsAt: string | null;
}

export interface VerifySubscriptionResult {
  status: SubscriptionStatus;
  active: boolean;
  scheduled?: boolean;
  pending?: boolean;
  startsAt?: string | null;
  message: string;
}

export interface CreditEntry {
  id: number;
  delta: number;
  balanceAfter: number;
  reason: string;
  reference: string | null;
  createdAt: string;
}

export interface CreditSummary {
  balance: number;
  monthlyAllowance: number;
  periodStart: string;
  allocatedThisPeriod: number;
  usedThisPeriod: number;
  page: number;
  pageSize: number;
  total: number;
  entries: CreditEntry[];
}

export interface PaymentRecord {
  id: string;
  date: string;
  paymentId: string;
  kind: 'topup' | 'subscription';
  description: string;
  amount: number;
  amountRefunded: number;
  currency: string;
  status: string;
  credits: number;
  receiptUrl: string | null;
}

export interface Paged<T> {
  page: number;
  pageSize: number;
  total: number;
  items: T[];
}

function token(): string {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return session.token;
}

export const getPlans = () =>
  apiRequest<{ paymentsConfigured: boolean; currency: string; features: FeatureLabel[]; plans: Plan[] }>('/api/subscription/plans', { token: token() });

export const getCurrentSubscription = () => apiRequest<CurrentSubscription>('/api/subscription/current', { token: token() });

/** Only the plan code and cycle are sent; the server decides the price, credits and kind of change. */
export const startSubscriptionCheckout = (planCode: string, billingCycle: BillingCycle) =>
  apiRequest<CheckoutSession>('/api/subscription/checkout', { method: 'POST', token: token(), body: { planCode, billingCycle } });

export const verifySubscription = (subscriptionId: string, paymentId: string, signature: string) =>
  apiRequest<VerifySubscriptionResult>('/api/subscription/verify', { method: 'POST', token: token(), body: { subscriptionId, paymentId, signature } });

export const cancelSubscription = () =>
  apiRequest<{ cancelled: boolean; accessEndsAt: string | null; message: string }>('/api/subscription/cancel', { method: 'POST', token: token() });

export const renewSubscription = () => apiRequest<CheckoutSession>('/api/subscription/renew', { method: 'POST', token: token() });

export const getCreditSummary = (page = 1) => apiRequest<CreditSummary>(`/api/subscription/credits?page=${page}`, { token: token() });

export const getPaymentHistory = (page = 1) => apiRequest<Paged<PaymentRecord>>(`/api/subscription/payments?page=${page}`, { token: token() });

/** Formats an amount in the smallest unit, e.g. 49900 INR → ₹499. */
export function formatMoney(amount: number | null | undefined, currency = 'INR'): string {
  if (amount == null) return '—';
  const value = amount / 100;
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: value % 1 === 0 ? 0 : 2 }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
