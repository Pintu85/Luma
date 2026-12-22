import { useRef, useState } from 'react';
import { Camera, ImageIcon, Loader2, Search, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { QUICK_CHIPS, type QuickChipId } from '@/lib/quickPost';
import { offeringKey } from '@/lib/playbooks';
import { cn, readImageAsDataUrl } from '@/lib/utils';
import { formatProductPrice } from '@/lib/productPhoto';
import type { Offering } from '@/types';

interface QuickBriefProps {
  offerings: Offering[];
  loading: boolean;
  selectedKey: string | null;
  onSelectOffering: (key: string | null) => void;
  photo: string | null;
  onPhoto: (dataUrl: string | null) => void;
  chip: QuickChipId;
  onChip: (id: QuickChipId) => void;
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

const VISIBLE_PRODUCTS = 7;
const CHIP_ICONS: Record<QuickChipId, string> = { new: '✨', sale: '🏷️', restock: '📦', festival: '🎉' };

/** Quick post, step 1: a photo, what it is for, and an optional line. Everything else is decided for the owner. */
export function QuickBrief(props: QuickBriefProps) {
  const {
    offerings, loading, selectedKey, onSelectOffering, photo, onPhoto, chip, onChip, text, onText, offer, onOffer,
    error, generating, credits, onGenerate, onSwitchToDetailed, onError,
  } = props;
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeChip = QUICK_CHIPS.find((item) => item.id === chip) ?? QUICK_CHIPS[0];
  const filtered = query.trim()
    ? offerings.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()))
    : offerings;
  const shown = query.trim() ? filtered.slice(0, 24) : filtered.slice(0, VISIBLE_PRODUCTS);
  const needsText = !selectedKey;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await readImageAsDataUrl(file, 1200, 0.86);
      onSelectOffering(null);
      onPhoto(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'That photo could not be added.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const selectedOffering = selectedKey ? offerings.find((item) => offeringKey(item.source, item.id) === selectedKey) : undefined;
  const stagePhoto = photo ?? selectedOffering?.imageUrl ?? null;
  const stagePrice = selectedOffering ? formatProductPrice(selectedOffering.price, selectedOffering.currency) : '';
  const clearStage = () => { onPhoto(null); onSelectOffering(null); };
  const thumb = 'relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20';
  const stepBadge = 'mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[11px] font-extrabold text-white';

  return (
    <section className="card overflow-hidden" aria-label="Quick post">
      <div className="border-b border-line bg-gradient-to-r from-brand-500/10 via-brand-500/5 to-transparent px-5 py-5 sm:px-7">
        <span className="eyebrow">Quick post</span>
        <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink">Make a post in under a minute</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Add a photo, say what it is. Luma writes the caption and designs the post for you.
        </p>
      </div>

      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-8">
        {/* 1. Photo stage */}
        <div>
          <h3 className="label"><span className={stepBadge}>1</span>Your photo</h3>
          <input ref={fileRef} id="quick-photo" type="file" accept="image/*" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} />
          <div className="mt-1.5">
            {stagePhoto ? (
              <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-line bg-surface2 shadow-sm">
                <img src={stagePhoto} alt={selectedOffering ? selectedOffering.name : 'Your uploaded photo'} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={clearStage}
                  aria-label="Remove this photo"
                  className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-ink/70 text-white backdrop-blur transition hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
                {selectedOffering && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3.5 pb-3 pt-10 text-white">
                    <p className="line-clamp-1 text-sm font-bold">{selectedOffering.name}</p>
                    {stagePrice && <p className="text-xs font-medium text-white/80">{stagePrice}</p>}
                  </div>
                )}
                <label
                  htmlFor="quick-photo"
                  className="absolute bottom-3 right-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-bold text-ink shadow transition hover:bg-white"
                  style={selectedOffering ? { bottom: 'auto', top: 10, right: 52 } : undefined}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />Change
                </label>
              </div>
            ) : (
              <label
                htmlFor="quick-photo"
                className={cn(
                  'flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface2/40 px-6 text-center transition hover:border-brand-300 hover:bg-brand-50/40 dark:hover:bg-white/[0.03]',
                  uploading && 'pointer-events-none opacity-60',
                )}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-500/10 text-brand-600">
                  {uploading ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" /> : <Camera className="h-7 w-7" aria-hidden="true" />}
                </span>
                <span className="text-sm font-extrabold text-ink">Upload or take a photo</span>
                <span className="text-xs leading-relaxed text-muted">Your product, your dish, your shop.<br />Or pick one from your products below.</span>
              </label>
            )}
          </div>

          {(loading || offerings.length > 0) && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Or pick a product</p>
              {offerings.length > VISIBLE_PRODUCTS && (
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search your ${offerings.length} products`} aria-label="Search your products" className="input pl-9" />
                </div>
              )}
              <div className="flex gap-2 overflow-x-auto pb-1.5">
                {loading && offerings.length === 0 && Array.from({ length: 3 }).map((_, index) => <div key={index} className={cn(thumb, 'skeleton border-transparent')} />)}
                {shown.map((item) => {
                  const key = offeringKey(item.source, item.id);
                  const selected = key === selectedKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      title={item.name}
                      onClick={() => { onPhoto(null); onSelectOffering(selected ? null : key); }}
                      aria-pressed={selected}
                      aria-label={item.name}
                      className={cn(thumb, 'bg-surface2', selected ? 'border-brand-500 ring-4 ring-brand-500/15' : 'border-line hover:border-brand-200')}
                    >
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-muted"><ImageIcon className="h-5 w-5" aria-hidden="true" /></span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {!loading && offerings.length === 0 && !photo && (
            <p className="help mt-3">No products yet. Upload a photo of what you want to post about.</p>
          )}
        </div>

        {/* Right: purpose, words, offer */}
        <div className="flex flex-col gap-6">
          <div>
            <h3 className="label"><span className={stepBadge}>2</span>What is this post for?</h3>
            <div className="mt-1.5 grid grid-cols-2 gap-2.5" role="group" aria-label="Post purpose">
              {QUICK_CHIPS.map((item) => (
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
                  <span className="text-lg leading-none" aria-hidden="true">{CHIP_ICONS[item.id]}</span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="quick-text" className="label">
              <span className={stepBadge}>3</span>Tell us about it {needsText ? <span className="text-rose-500">*</span> : <span className="font-medium text-muted">(optional)</span>}
            </label>
            <textarea
              id="quick-text"
              value={text}
              onChange={(event) => onText(event.target.value)}
              rows={3}
              maxLength={200}
              placeholder={activeChip.placeholder}
              className="input mt-1.5 resize-y leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="quick-offer" className="label">
              <span className={stepBadge}>4</span>Price or offer <span className="font-medium text-muted">(optional)</span>
            </label>
            <input
              id="quick-offer"
              value={offer}
              onChange={(event) => onOffer(event.target.value)}
              maxLength={60}
              placeholder="₹1,099 or 40% off this week"
              className="input mt-1.5"
            />
            <p className="help">Only what you type here is used as an offer. Luma never makes one up.</p>
          </div>
        </div>
      </div>

      {error && <p role="alert" className="mx-5 mb-2 rounded-xl sm:mx-7 bg-rose-500/10 px-3 py-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300">{error}</p>}

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-line bg-surface2/30 px-5 py-4 sm:flex-row sm:items-center sm:px-7">
        <button type="button" onClick={onSwitchToDetailed} className="self-start rounded-lg px-1 py-1 text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline sm:self-auto">
          I want more control (detailed form)
        </button>
        <div className="flex items-center gap-3 sm:justify-end">
          <span className="hidden items-center gap-1.5 text-xs text-muted sm:inline-flex">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />Uses 1 AI credit · {credits} left
          </span>
          <Button size="lg" onClick={onGenerate} loading={generating} disabled={generating || uploading} className="w-full sm:w-auto">
            {!generating && <Sparkles className="h-4 w-4" aria-hidden="true" />}
            {generating ? 'Creating your post…' : 'Create my post'}
          </Button>
        </div>
      </div>
    </section>
  );
}
