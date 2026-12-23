import { ArrowRight, Check, Palette, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PostCreative, formatRatio } from '@/components/creative/PostCreative';
import type { QuickLook } from '@/lib/quickPost';
import { cn } from '@/lib/utils';
import type { Business, PostDesign } from '@/types';

interface QuickResultProps {
  business: Business;
  design: PostDesign;
  looks: QuickLook[];
  lookId: string;
  onSelectLook: (look: QuickLook) => void;
  captions: string[];
  selectedCaption: number;
  onSelectCaption: (index: number) => void;
  onEditCaption: (value: string) => void;
  hashtags: string[];
  badges: string[];
  onDesign: <K extends keyof PostDesign>(key: K, value: PostDesign[K]) => void;
  generating: boolean;
  credits: number;
  onRegenerate: () => void;
  onContinue: () => void;
  onCustomize: () => void;
  onMoreOptions: () => void;
  onBack: () => void;
}

/** Quick post, step 2: pick one of four finished looks, glance at the caption, publish. */
export function QuickResult(props: QuickResultProps) {
  const {
    business, design, looks, lookId, onSelectLook, captions, selectedCaption, onSelectCaption, onEditCaption, hashtags,
    badges, onDesign, generating, credits, onRegenerate, onContinue, onCustomize, onMoreOptions, onBack,
  } = props;

  if (generating) {
    return (
      <section className="card p-5 sm:p-6" aria-label="Creating your post" aria-busy="true">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
            <Sparkles className="h-5 w-5 animate-pulse-soft" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Creating your post for {business.name}…</h2>
            <p className="text-xs text-muted">Writing the caption and designing four looks. This takes a few seconds.</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton aspect-[4/5] rounded-2xl" />)}
        </div>
      </section>
    );
  }

  const caption = captions[selectedCaption] ?? captions[0] ?? '';
  const stickerChips = [...badges, 'SALE'].filter((value, index, all) => all.indexOf(value) === index).slice(0, 5);

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6" aria-label="Choose a look">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="eyebrow">Your post is ready</span>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink">Pick the look you like best</h2>
            <p className="mt-1 text-sm text-muted">Tap a design. You can change any words below.</p>
          </div>
          <Button variant="secondary" size="sm" onClick={onRegenerate}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />New caption · 1 credit
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Post looks">
          {looks.map((look) => {
            const selected = look.id === lookId;
            const preview: PostDesign = { ...design, ...look.patch, format: '4:5' };
            return (
              <button
                key={look.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onSelectLook(look)}
                className={cn(
                  'group overflow-hidden rounded-2xl border-2 bg-surface text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                  selected ? 'border-brand-500 shadow-glow' : 'border-line hover:border-brand-200',
                )}
              >
                <span className="pointer-events-none block w-full overflow-hidden" style={{ aspectRatio: formatRatio('4:5') }} aria-hidden="true">
                  <PostCreative design={preview} business={business} />
                </span>
                <span className="flex items-center gap-2 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-ink">{look.label}</span>
                    <span className="block truncate text-[11px] text-muted">{look.note}</span>
                  </span>
                  {selected && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white"><Check className="h-3 w-3" aria-hidden="true" /></span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card p-5 sm:p-6" aria-label="Caption and text">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-bold text-ink">Your caption</h3>
          {captions.length > 1 && (
            <div className="flex gap-1.5" role="group" aria-label="Caption options">
              {captions.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => onSelectCaption(index)}
                  aria-pressed={index === selectedCaption}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30',
                    index === selectedCaption ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-white/5 dark:text-brand-200' : 'border-line text-muted hover:text-ink',
                  )}
                >
                  Option {index + 1}
                </button>
              ))}
            </div>
          )}
        </div>
        <label htmlFor="quick-caption" className="sr-only">Caption</label>
        <textarea
          id="quick-caption"
          value={caption}
          onChange={(event) => onEditCaption(event.target.value)}
          rows={6}
          className="input mt-3 resize-y text-[13px] leading-relaxed"
        />
        {hashtags.length > 0 && (
          <p className="mt-2 text-xs text-muted">
            {hashtags.length} hashtags added: <span className="font-medium text-brand-700 dark:text-brand-200">{hashtags.slice(0, 4).join(' ')}</span>
            {hashtags.length > 4 ? ` +${hashtags.length - 4} more` : ''}
          </p>
        )}

        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-[15px] font-bold text-ink">Words on the picture</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="quick-headline" className="label">Headline</label>
              <input id="quick-headline" value={design.overlayTitle} onChange={(event) => onDesign('overlayTitle', event.target.value)} maxLength={70} className="input" />
            </div>
            {design.templateId === 'showcase' && (
              <>
                <div>
                  <label htmlFor="quick-sticker" className="label">Corner sticker</label>
                  <input id="quick-sticker" value={design.overlayBadge ?? ''} onChange={(event) => onDesign('overlayBadge', event.target.value.toUpperCase())} maxLength={18} placeholder="e.g. NEW ARRIVAL" className="input" />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {stickerChips.map((value) => (
                      <button key={value} type="button" onClick={() => onDesign('overlayBadge', value)} className={cn('rounded-full border px-2.5 py-1 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30', design.overlayBadge === value ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-white/5 dark:text-brand-200' : 'border-line text-muted hover:text-ink')}>{value}</button>
                    ))}
                    {design.overlayBadge && <button type="button" onClick={() => onDesign('overlayBadge', '')} className="px-1.5 py-1 text-[11px] font-bold text-muted hover:text-ink hover:underline">None</button>}
                  </div>
                </div>
                <div>
                  <label htmlFor="quick-price" className="label">Price on the picture</label>
                  <input id="quick-price" value={design.overlayPrice ?? ''} onChange={(event) => onDesign('overlayPrice', event.target.value)} maxLength={16} placeholder="Leave empty to hide" className="input" />
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <label htmlFor="quick-button" className="label">Button text</label>
              <input id="quick-button" value={design.overlayCta} onChange={(event) => onDesign('overlayCta', event.target.value)} maxLength={40} className="input" />
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onBack}>Change photo or details</Button>
          <Button variant="ghost" size="sm" onClick={onCustomize}><Palette className="h-4 w-4" aria-hidden="true" />Customize design</Button>
          <Button variant="ghost" size="sm" onClick={onMoreOptions}>All AI options</Button>
        </div>
        <Button size="lg" onClick={onContinue}>
          Review &amp; publish <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <p className="px-1 text-center text-xs text-muted">{credits} AI credits left. Choosing looks and editing words is free.</p>
    </div>
  );
}
