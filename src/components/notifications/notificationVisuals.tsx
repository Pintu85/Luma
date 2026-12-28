import type { ComponentType } from 'react';
import { CreditCard, Crown, Link2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import type { NotificationCategory, NotificationSeverity } from '@/services/notificationsApi';

type Icon = ComponentType<{ className?: string }>;

export const CATEGORY_VISUALS: Record<NotificationCategory, { icon: Icon; className: string }> = {
  social: { icon: Send, className: 'bg-sky-500/12 text-sky-600 dark:text-sky-300' },
  ai: { icon: Sparkles, className: 'bg-brand-500/10 text-brand-600 dark:text-brand-300' },
  payments: { icon: CreditCard, className: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
  subscription: { icon: Crown, className: 'bg-amber-500/12 text-amber-600 dark:text-amber-300' },
  integrations: { icon: Link2, className: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300' },
  account: { icon: ShieldCheck, className: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
};

export function categoryVisual(category: string) {
  return CATEGORY_VISUALS[category as NotificationCategory] ?? CATEGORY_VISUALS.account;
}

export const SEVERITY_DOT: Record<NotificationSeverity, string> = {
  info: 'bg-slate-400',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-rose-500',
};

export const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  success: { label: 'Done', className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  failed: { label: 'Failed', className: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-500/12 text-slate-600 dark:text-slate-300' },
  scheduled: { label: 'Scheduled', className: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' },
  info: { label: 'Info', className: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
};

export function platformLabel(platform: string | null | undefined): string | null {
  switch (platform) {
    case 'facebook':
      return 'Facebook';
    case 'instagram':
      return 'Instagram';
    case 'shopify':
      return 'Shopify';
    case 'woocommerce':
      return 'WooCommerce';
    case 'razorpay':
      return 'Razorpay';
    default:
      return platform ?? null;
  }
}
