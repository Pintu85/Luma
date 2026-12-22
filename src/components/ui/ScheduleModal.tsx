import { useEffect, useState } from 'react';
import { CalendarClock, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { addDays, formatDateTime, fromDateTimeLocal, toDateTimeLocal } from '@/lib/utils';

export interface ScheduleModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (isoDate: string) => void;
  title?: string;
  description?: string;
  initialDate?: string | Date | null;
  confirmLabel?: string;
}

function defaultDate(): Date {
  const date = addDays(new Date(), 1);
  date.setHours(10, 0, 0, 0);
  return date;
}

export function ScheduleModal({
  open,
  onClose,
  onConfirm,
  title = 'Schedule content',
  description = 'Pick a date and time for your content calendar.',
  initialDate,
  confirmLabel = 'Schedule',
}: ScheduleModalProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const source = initialDate ? new Date(initialDate) : defaultDate();
    const valid = source instanceof Date && !Number.isNaN(source.getTime());
    const next = valid ? source : defaultDate();
    setValue(toDateTimeLocal(next.toISOString()));
    setError('');
  }, [open, initialDate]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!value) {
      setError('Choose a date and time to continue.');
      return;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      setError('That date does not look right. Choose it again.');
      return;
    }
    if (date.getTime() <= Date.now()) {
      setError('Choose a future date and time.');
      return;
    }
    onConfirm(date.toISOString());
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="schedule-form" disabled={!value}>
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="schedule-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="schedule-date" className="label">
          Date and time
        </label>
        <input
          id="schedule-date"
          type="datetime-local"
          className={`input ${error ? 'input-error' : ''}`}
          value={value}
          min={toDateTimeLocal(new Date().toISOString())}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError('');
          }}
        />
        {error ? (
          <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
        ) : (
          value &&
          !Number.isNaN(new Date(value).getTime()) && (
            <p className="help">Planned for {formatDateTime(fromDateTimeLocal(value))} (your local time).</p>
          )
        )}
        <div className="mt-4 flex gap-2.5 rounded-xl bg-brand-50/80 p-3 text-xs leading-relaxed text-brand-900 dark:bg-brand-500/10 dark:text-brand-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
          <span>Luma does not publish Instagram posts or Reels automatically at the scheduled time. The schedule is a plan in your calendar: open the item then and press Publish. You can change or remove the schedule later from the Content Library or Calendar.</span>
        </div>
      </form>
    </Modal>
  );
}
