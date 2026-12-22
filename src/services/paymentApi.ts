import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface PaymentStatus {
  configured: boolean;
  testMode: boolean;
  keyId: string | null;
  currency: string;
  /** Number of credit packs configured on the server. 0 means nothing can be bought yet. */
  plansAvailable: number;
}

/** A credit pack. Price and credits are set on the server; the browser only picks a pack by id. */
export interface CreditPlan {
  id: string;
  name: string;
  credits: number;
  /** In the smallest currency unit (paise for INR). */
  amount: number;
}

export interface CreateOrderResult {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  credits: number;
  planId: string;
}

export interface VerifyPaymentResult {
  verified: boolean;
  /** True when this payment had already been credited (a retry or a second tab). */
  alreadyProcessed?: boolean;
  /** True when the bank has authorised the payment but it is not captured yet. No credits yet. */
  pending?: boolean;
  creditsAdded?: number;
  /** The new balance, when credits were granted. */
  credits?: number;
  message?: string;
}

function token(): string {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return session.token;
}

export async function getPaymentStatus(): Promise<PaymentStatus> {
  return apiRequest<PaymentStatus>('/api/payment/status', { token: token() });
}

export async function getPaymentPlans(): Promise<{ configured: boolean; currency: string; plans: CreditPlan[] }> {
  return apiRequest('/api/payment/plans', { token: token() });
}

/** Starts a purchase of one server-defined credit pack. */
export async function createPaymentOrder(planId: string): Promise<CreateOrderResult> {
  return apiRequest<CreateOrderResult>('/api/payment/orders', {
    method: 'POST',
    token: token(),
    body: { planId },
  });
}

/**
 * Sends Razorpay Checkout's result to the server, which checks the signature and the payment with
 * Razorpay before adding credits. The browser never says how many credits to add.
 */
export async function verifyPayment(orderId: string, paymentId: string, signature: string): Promise<VerifyPaymentResult> {
  return apiRequest<VerifyPaymentResult>('/api/payment/verify', {
    method: 'POST',
    token: token(),
    body: { orderId, paymentId, signature },
  });
}
