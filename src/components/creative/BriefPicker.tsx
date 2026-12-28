import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Image as ImageIcon, Loader2, Package, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { offeringKey } from '@/lib/playbooks';
import type { Offering, OfferingNeed } from '@/types';

export interface FormatOption {
  id: string;
  name: string;
  description: string;
}

/**
 * Grid of goal-based formats (post types or Reel templates) from the active playbook.
 * Clicking the selected card again clears it, which means "write from my own notes".
 */
export function FormatGrid({
  label,
  hint,
  options,
  value,
  onChange,
  loading = false,
}: {
  label: string;
  hint: string;
  options: FormatOption[];
  value: string;
  onChange: (id: string) => void;
  loading?: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="label mb-0">{label}</span>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" aria-label="Loading formats" />}
      </div>
      <p className="mb-2.5 text-xs text-muted">{hint}</p>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" role="group" aria-label={label}>
        {options.map((option) => {
          const selected = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(selected ? '' : option.id)}
              aria-pressed={selected}
              className={cn(
                'flex items-start justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25',
                selected
                  ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:ring-brand-500/40'
                  : 'border-line bg-surface hover:border-brand-200',
              )}
            >
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-ink">{option.name}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-muted">{option.description}</span>
              </span>
              {selected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function formatPrice(offering: Offering): string {
  if (offering.price === null) return '';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: offering.currency, maximumFractionDigits: 2 }).format(offering.price);
  } catch {
    return `${offering.price} ${offering.currency}`;
  }
}

function Thumb({ offering, size = 'h-10 w-10' }: { offering: Offering; size?: string }) {
  return offering.imageUrl ? (
    <img src={offering.imageUrl} alt="" className={cn(size, 'shrink-0 rounded-lg border border-line object-cover')} loading="lazy" />
  ) : (
    <span className={cn(size, 'flex shrink-0 items-center justify-center rounded-lg border border-line bg-surface2 text-muted')}>
      <ImageIcon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

/**
 * Pick a product or service so the AI writes about real facts (name, price, details)
 * instead of a generic topic. Shows Luma catalogue and synced Shopify products together.
 */
export function OfferingPicker({
  offerings,
  loading,
  value,
  onChange,
  need,
  error,
  usePhoto,
  onUsePhotoChange,
}: {
  offerings: Offering[];
  loading: boolean;
  value: string | null;
  onChange: (key: string | null) => void;
  need: OfferingNeed;
  error?: string;
  /** Whether the AI may look at the product photo. Shown only when the product has one. */
  usePhoto?: boolean;
  onUsePhotoChange?: (next: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selected = value ? offerings.find((item) => offeringKey(item.source, item.id) === value) ?? null : null;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return offerings;
    return offerings.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(term));
  }, [offerings, query]);

  if (need === 'none') return null;

  const label = (
    <span className="label">
      Product or service to feature {need === 'required' ? <span className="text-rose-500">*</span> : <span className="font-normal text-muted">(optional)</span>}
    </span>
  );

  if (selected && !open) {
    return (
      <div>
        {label}
        <div className="flex items-center gap-3 rounded-xl border border-brand-300 bg-brand-50/40 p-3 dark:border-brand-500/40 dark:bg-brand-500/10">
          <Thumb offering={selected} size="h-12 w-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-ink">{selected.name}</p>
            <p className="truncate text-[11px] text-muted">
              {[selected.category, formatPrice(selected), selected.source === 'shopify' ? 'Shopify' : ''].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300 dark:hover:bg-white/5">
            Change
          </button>
          <button type="button" onClick={() => onChange(null)} aria-label="Remove product" className="rounded-lg p-1.5 text-muted transition hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {selected.imageUrl && onUsePhotoChange ? (
          <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={usePhoto ?? true}
              onChange={(event) => onUsePhotoChange(event.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-line accent-brand-600"
            />
            <span>
              <span className="font-semibold text-ink">Let AI look at the product photo.</span> The copy can describe visible colours, patterns and details, and you get feedback on the photo.
            </span>
          </label>
        ) : null}
        <p className="mt-1.5 text-xs text-muted">Luma uses this product's real name, price and details. It never invents offers.</p>
      </div>
    );
  }

  return (
    <div>
      {label}
      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface2/40 px-3.5 py-3 text-xs text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Loading your products…
        </div>
      ) : offerings.length === 0 ? (
        <div className={cn('flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-3.5 py-3', error ? 'border-rose-300' : 'border-line')}>
          <span className="flex items-center gap-2 text-xs text-muted">
            <Package className="h-4 w-4" aria-hidden="true" />No products yet. Add or import them so the AI can write about real items.
          </span>
          <Link to="/products" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">Open Products</Link>
        </div>
      ) : (
        <div className={cn('rounded-xl border bg-surface', error ? 'border-rose-300' : 'border-line')}>
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${offerings.length} products`}
              aria-label="Search products"
              className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-muted"
            />
            {selected && (
              <button type="button" onClick={() => setOpen(false)} className="shrink-0 text-[11px] font-bold text-muted hover:text-ink">Cancel</button>
            )}
          </div>
          <ul className="max-h-60 overflow-y-auto p-1.5" role="listbox" aria-label="Products">
            {filtered.length === 0 && <li className="px-3 py-3 text-xs text-muted">No product matches “{query}”.</li>}
            {filtered.map((item) => {
              const key = offeringKey(item.source, item.id);
              const isSelected = key === value;
              return (
                <li key={key}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => { onChange(key); setOpen(false); setQuery(''); }}
                    className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', isSelected && 'bg-brand-50/60 dark:bg-brand-500/10')}
                  >
                    <Thumb offering={item} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{item.name}</span>
                      <span className="block truncate text-[11px] text-muted">{[item.category, formatPrice(item)].filter(Boolean).join(' · ')}</span>
                    </span>
                    {item.source === 'shopify' && <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Shopify</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {error && <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}

export interface PhotoResult {
  /** The owner asked the AI to look at a product photo. */
  requested: boolean;
  /** The AI that answered actually saw it. */
  used: boolean;
  note: string;
}

/** What the AI thought of the product photo, or why it could not look at it this time. */
export function PhotoFeedback({ result }: { result: PhotoResult | null }) {
  if (!result?.requested) return null;
  if (result.used && result.note) {
    return (
      <div className="flex gap-3 rounded-2xl border border-sky-200/70 bg-sky-50/70 p-4 dark:border-sky-500/25 dark:bg-sky-500/10" role="note">
        <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" aria-hidden="true" />
        <p className="text-[13px] leading-relaxed text-sky-950 dark:text-sky-50">
          <span className="font-bold">About your photo: </span>{result.note}
        </p>
      </div>
    );
  }
  if (result.used) return null;
  return (
    <p className="rounded-xl border border-line bg-surface2/50 px-3.5 py-2.5 text-xs text-muted" role="note">
      Luma could not look at the product photo this time (the photo could not be read, or the backup AI answered), so this copy is based on the product details only.
    </p>
  );
}
