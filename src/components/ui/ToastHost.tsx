import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { ToastTone } from '@/types';

const TONE_STYLES: Record<ToastTone, { icon: typeof CheckCircle2; iconClass: string; ringClass: string }> = {
  success: { icon: CheckCircle2, iconClass: 'text-emerald-600 dark:text-emerald-400', ringClass: 'bg-emerald-500/10' },
  error: { icon: AlertCircle, iconClass: 'text-rose-600 dark:text-rose-400', ringClass: 'bg-rose-500/10' },
  info: { icon: Info, iconClass: 'text-brand-600 dark:text-brand-300', ringClass: 'bg-brand-500/10' },
};

export function ToastHost() {
  const toasts = useAppStore((state) => state.toasts);
  const dismissToast = useAppStore((state) => state.dismissToast);

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 sm:bottom-6 sm:right-6"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const tone = TONE_STYLES[toast.tone];
          const Icon = tone.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.97 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface/95 p-3.5 pr-2.5 text-sm text-ink shadow-lift backdrop-blur-xl"
              role="status"
            >
              <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone.ringClass}`}>
                <Icon className={`h-4 w-4 ${tone.iconClass}`} aria-hidden="true" />
              </span>
              <p className="flex-1 py-1 leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-lg p-1.5 text-muted transition hover:bg-ink/5 hover:text-ink"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
