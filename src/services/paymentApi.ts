import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

export interface PaymentStatus {
  configured: boolean;
  testMode: boolean;
  keyId: string | null;
  currency: string;
}

export interface CreateOrderResult {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  credits: number;
}

export async function getPaymentStatus(): Promise<PaymentStatus> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<PaymentStatus>('/api/payment/status', { token: session.token });
}

export async function createPaymentOrder(amountPaise: number, credits: number, receipt?: string): Promise<CreateOrderResult> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<CreateOrderResult>('/api/payment/orders', {
    method: 'POST',
    token: session.token,
    body: { amountPaise, credits, receipt },
  });
}

export async function verifyPayment(orderId: string, paymentId: string, signature: string, credits: number): Promise<{ verified: boolean; credits: number }> {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return apiRequest<{ verified: boolean; credits: number }>('/api/payment/verify', {
    method: 'POST',
    token: session.token,
    body: { orderId, paymentId, signature, credits },
  });
}