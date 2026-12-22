/**
 * Loads Razorpay Checkout on demand and opens it for a server-created order or subscription.
 * Checkout's success callback is only a hint: the caller must send the result to the Luma server,
 * which checks the signature and the payment with Razorpay before anything changes.
 */

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_order_id?: string;
  razorpay_subscription_id?: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let loading: Promise<RazorpayConstructor> | null = null;

function loadCheckout(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (loading) return loading;
  loading = new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay Checkout did not load.')));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Razorpay Checkout could not be loaded. Check your connection and try again.'));
    };
    document.body.appendChild(script);
  });
  return loading;
}

export interface CheckoutTarget {
  keyId: string;
  /** Exactly one of these comes from the server. */
  orderId?: string;
  subscriptionId?: string;
  /** Shown in the Checkout header only; Razorpay charges what the server's order or plan says. */
  amount?: number;
  currency?: string;
  name: string;
  description: string;
  prefill?: { name?: string; email?: string };
}

export type CheckoutResult =
  | { kind: 'success'; paymentId: string; signature: string; orderId?: string; subscriptionId?: string }
  | { kind: 'dismissed' }
  | { kind: 'failed'; message: string };

/** Opens Checkout and resolves once: success (to verify on the server), dismissed, or failed. */
export async function openRazorpayCheckout(target: CheckoutTarget): Promise<CheckoutResult> {
  const Razorpay = await loadCheckout();
  return new Promise<CheckoutResult>((resolve) => {
    let settled = false;
    const settle = (result: CheckoutResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const options: Record<string, unknown> = {
      key: target.keyId,
      name: target.name,
      description: target.description,
      prefill: target.prefill,
      theme: { color: '#7c3aed' },
      handler: (response: RazorpaySuccess) =>
        settle({
          kind: 'success',
          paymentId: response.razorpay_payment_id,
          signature: response.razorpay_signature,
          orderId: response.razorpay_order_id,
          subscriptionId: response.razorpay_subscription_id,
        }),
      modal: { ondismiss: () => settle({ kind: 'dismissed' }), confirm_close: true },
    };
    if (target.subscriptionId) options.subscription_id = target.subscriptionId;
    if (target.orderId) {
      options.order_id = target.orderId;
      options.amount = target.amount;
      options.currency = target.currency;
    }
    const checkout = new Razorpay(options);
    checkout.on('payment.failed', (response) =>
      settle({ kind: 'failed', message: response.error?.description || 'The payment did not go through. Nothing was charged.' }),
    );
    checkout.open();
  });
}
