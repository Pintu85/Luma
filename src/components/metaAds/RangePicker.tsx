import { useState } from 'react';
import { cn, toDateInput } from '@/lib/utils';
import { RANGE_OPTIONS, type RangeQuery } from '@/services/metaAdsApi';

/** Date filters for Meta Ads reports. Custom ranges apply only once both dates are valid. */
export function RangePicker({ value, onChange }: { value: RangeQuery; onChange: (q: RangeQuery) => void }) {
  const [from, setFrom] = useState(value.from ?? '');
  const [to, setTo] = useState(value.to ?? '');
  const today = toDateInput(new Date());
  const error = value.range === 'custom'
    ? !from || !to ? 'Choose a start and an end date.' : to < from ? 'The end date must be on or after the start date.' : ''
    : '';

  return (
    <div className="card mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
        {RANGE_OPTIONS.map((r) => (
          <button
            key={r.id}
            type="button"
            className={cn('chip', value.range === r.id && 'chip-active')}
            aria-pressed={value.range === r.id}
            onClick={() => onChange(r.id === 'custom' ? { range: 'custom', from, to } : { range: r.id })}
          >
            {r.label}
          </button>
        ))}
      </div>
      {value.range === 'custom' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="label text-xs">From
            <input type="date" className="input mt-1" max={today} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="label text-xs">To
            <input type="date" className="input mt-1" max={today} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button type="button" className="btn-secondary h-10 rounded-xl px-3 text-sm" disabled={Boolean(error)}
            onClick={() => onChange({ range: 'custom', from, to })}>Apply</button>
          {error && <p className="w-full text-xs text-rose-600 dark:text-rose-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
