import { AlertTriangle, Info, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
}: ConfirmDialogProps) {
  const Icon = tone === 'danger' ? Trash2 : Info;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      showClose={false}
      title={null}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
      bodyClassName="pt-6"
    >
      <div className="flex gap-4">
        <div
          className={
            tone === 'danger'
              ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400'
              : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300'
          }
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 pt-0.5">
          <h2 className="text-lg font-bold tracking-tight text-ink">{title}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{description}</p>
          {tone === 'danger' && (
            <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              This action cannot be undone.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
