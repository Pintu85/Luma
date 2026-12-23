import { useRef, useState } from 'react';
import { Camera, ImageIcon, Loader2, Plus, Search, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { QUICK_REEL_CHIPS, type QuickReelChipId } from '@/lib/quickReel';
import { offeringKey } from '@/lib/playbooks';
import { cn, readImageAsDataUrl } from '@/lib/utils';
import { formatProductPrice } from '@/lib/productPhoto';
import type { Offering, ReelMedia } from '@/types';

interface QuickReelBriefProps {
  offerings: Offering[];
  loading: boolean;
  selectedKey: string | null;
  onSelectOffering: (key: string | null) => void;
  /** Photos that will become the Reel. */
  photos: ReelMedia[];
  maxPhotos: number;
  onAddPhotos: (items: { name: string; src: string }[]) => void;
  onRemovePhoto: (id: string) => void;
  onUseProductPhoto: (offering: Offering) => void;
  chip: QuickReelChipId;
  onChip: (id: QuickReelChipId) => void;
  text: string;
  onText: (value: string) => void;
  offer: string;
  onOffer: (value: string) => void;
  error: string;
  generating: boolean;
  credits: number;
  onGenerate: () => void;
  onSwitchToDetailed: () => void;
  onError: (message: string) => void;
}

const VISIBLE_PRODUCTS = 8;

/** Quick Reel, step 1: photos, what the Reel is for, and one line. Length, style and structure are decided for the owner. */
export function QuickReelBrief(props: QuickReelBriefProps) {
  const {
    offerings, loading, selectedKey, onSelectOffering, photos, maxPhotos, onAddPhotos, onRemovePhoto, onUseProductPhoto,
    chip, onChip, text, onText, offer, onOffer, error, generating, credits, onGenerate, onSwitchToDetailed, onError,
  } = props;
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeChip = QUICK_REEL_CHIPS.find((item) => item.id === chip) ?? QUICK_REEL_CHIPS[0];
  const filtered = query.trim()
    ? offerings.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()))
    : offerings;
  const shown = query.trim() ? filtered.slice(0, 24) : filtered.slice(0, VISIBLE_PRODUCTS);
  const needsText = !selectedKey;
  const full = photos.length >= maxPhotos;
  const stepBadge = 'mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[11px] font-extrabold text-white';

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    const added: { name: string; src: string }[] = [];
    try {
      for (const file of Array.from(files).slice(0, Math.max(0, maxPhotos - photos.length))) {
        added.push({ name: file.name, src: await readImageAsDataUrl(file, 1080, 0.84) });
      }
      if (added.length) onAddPhotos(added);
      if (files.length > added.length && added.length === maxPhotos - photos.length) onError(`A Reel can have up to ${maxPhotos} photos. Extra photos were skipped.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'That photo could not be added.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section className="card overflow-hidden" aria-label="Quick Reel">
      <div className="border-b border-line bg-gradient-to-r from-brand-500/10 via-brand-500/5 to-transparent px-5 py-5 sm:px-7">
        <span className="eyebrow">Quick Reel</span>
        <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink">Turn your photos into a Reel</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Add 1 to {maxPhotos} photos and say what it is. Luma writes the text, picks the order and builds a ready-to-post video. No filming.
        </p>
      </div>

      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-8">
        {/* 1. Photos */}
        <div>
          <h3 className="label"><span className={stepBadge}>1</span>Your photos <span className="font-medium text-muted">({photos.length}/{maxPhotos})</span></h3>
          <input ref={fileRef} id="quick-reel-photos" type="file" accept="image/*" multiple className="sr-only" onChange={(event) => void handleFiles(event.target.files)} />
          <div className="mt-1.5 grid grid-cols-3 gap-2.5">
            {photos.map((item, index) => (
              <div key={item.id} className="relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-surface2">
                {item.src && <img src={item.src} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />}
                <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/70 px-1.5 py-0.5 text-[10px] font-bold text-white">{index + 1}</span>
                <button
                  type="button"
                  onClick={() => onRemovePhoto(item.id)}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink/70 text-white transition hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            {!full && (
              <label
                htmlFor="quick-reel-photos"
                className={cn(
                  'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line bg-surface2/40 px-2 text-center text-[12px] font-bold text-muted transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700 dark:hover:bg-white/[0.03]',
                  photos.length === 0 ? 'col-span-3 aspect-[16/10]' : 'aspect-[3/4]',
                  uploading && 'pointer-events-none opacity-60',
                )}
              >
                {uploading ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" /> : photos.length === 0 ? <Camera className="h-7 w-7" aria-hidden="true" /> : <Plus className="h-6 w-6" aria-hidden="true" />}
                {photos.length === 0 ? 'Upload or take photos' : 'Add photo'}
                {photos.length === 0 && <span className="text-xs font-medium">Pick several at once, in the order you want</span>}
              </label>
            )}
          </div>

          {(loading || offerings.length > 0) && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Or use a product photo</p>
              {offerings.length > VISIBLE_PRODUCTS && (
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search your ${offerings.length} products`} aria-label="Search your products" className="input pl-9" />
                </div>
              )}
              <div className="flex gap-2 overflow-x-auto pb-1.5">
                {loading && offerings.length === 0 && Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-16 w-16 shrink-0 rounded-xl" />)}
                {shown.map((item) => {
                  const key = offeringKey(item.source, item.id);
                  const selected = key === selectedKey;
                  const price = formatProductPrice(item.price, item.currency);
                  return (
                    <button
                      key={key}
                      type="button"
                      title={price ? `${item.name} · ${price}` : item.name}
                      aria-label={`Use ${item.name}`}
                      aria-pressed={selected}
                      disabled={!item.imageUrl}
                      onClick={() => { onSelectOffering(selected ? null : key); if (!selected) onUseProductPhoto(item); }}
                      className={cn(
                        'relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-surface2 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 disabled:opacity-40',
                        selected ? 'border-brand-500 ring-4 ring-brand-500/15' : 'border-line hover:border-brand-200',
                      )}
                    >
                      {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="flex h-full w-full items-center justify-center text-muted"><ImageIcon className="h-5 w-5" aria-hidden="true" /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: purpose, words, offer */}
        <div className="flex flex-col gap-6">
          <div>
            <h3 className="label"><span className={stepBadge}>2</span>What is this Reel for?</h3>
            <div className="mt-1.5 grid grid-cols-2 gap-2.5" role="group" aria-label="Reel purpose">
              {QUICK_REEL_CHIPS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChip(item.id)}
                  aria-pressed={chip === item.id}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-3 text-left text-[13.5px] font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                    chip === item.id ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-white/5 dark:text-brand-200' : 'border-line text-muted hover:border-brand-200 hover:text-ink',
                  )}
                >
                  <span className="text-lg leading-none" aria-hidden="true">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="quick-reel-text" className="label">
              <span className={stepBadge}>3</span>Tell us about it {needsText ? <span className="text-rose-500">*</span> : <span className="font-medium text-muted">(optional)</span>}
            </label>
            <textarea id="quick-reel-text" value={text} onChange={(event) => onText(event.target.value)} rows={3} maxLength={200} placeholder={activeChip.placeholder} className="input mt-1.5 resize-y leading-relaxed" />
          </div>

          <div>
            <label htmlFor="quick-reel-offer" className="label">
              <span className={stepBadge}>4</span>Price or offer <span className="font-medium text-muted">(optional)</span>
            </label>
            <input id="quick-reel-offer" value={offer} onChange={(event) => onOffer(event.target.value)} maxLength={60} placeholder="₹1,099 or 40% off this week" className="input mt-1.5" />
            <p className="help">Only what you type here is used as an offer. Luma never makes one up.</p>
          </div>
        </div>
      </div>

      {error && <p role="alert" className="mx-5 mb-2 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300 sm:mx-7">{error}</p>}

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-line bg-surface2/30 px-5 py-4 sm:flex-row sm:items-center sm:px-7">
        <button type="button" onClick={onSwitchToDetailed} className="self-start rounded-lg px-1 py-1 text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline sm:self-auto">
          I want more control (detailed form)
        </button>
        <div className="flex items-center gap-3 sm:justify-end">
          <span className="hidden items-center gap-1.5 text-xs text-muted sm:inline-flex"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" />Uses 1 AI credit · {credits} left</span>
          <Button size="lg" onClick={onGenerate} loading={generating} disabled={generating || uploading} className="w-full sm:w-auto">
            {!generating && <Sparkles className="h-4 w-4" aria-hidden="true" />}
            {generating ? 'Building your Reel…' : 'Create my Reel'}
          </Button>
        </div>
      </div>
    </section>
  );
}
