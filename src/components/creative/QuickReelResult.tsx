import { ArrowRight, Check, Palette, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ReelPlayer } from '@/components/creative/ReelPlayer';
import { cn } from '@/lib/utils';
import type { Business, Reel, ReelScene } from '@/types';

interface QuickReelResultProps {
  business: Business;
  reel: Reel;
  hookOptions: string[];
  hook: string;
  onSelectHook: (hook: string) => void;
  scenes: ReelScene[];
  onSceneText: (index: number, text: string) => void;
  caption: string;
  onCaption: (value: string) => void;
  generating: boolean;
  credits: number;
  onRegenerate: () => void;
  onContinue: () => void;
  onCustomize: () => void;
  onBack: () => void;
}

/** Quick Reel, step 2: watch the finished Reel, change the words if you like, then review and publish. */
export function QuickReelResult(props: QuickReelResultProps) {
  const { business, reel, hookOptions, hook, onSelectHook, scenes, onSceneText, caption, onCaption, generating, credits, onRegenerate, onContinue, onCustomize, onBack } = props;

  if (generating) {
    return (
      <section className="card p-6" aria-busy="true" aria-label="Building your Reel">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600"><Sparkles className="h-5 w-5 animate-pulse-soft" aria-hidden="true" /></span>
          <div>
            <h2 className="text-base font-bold text-ink">Luma is building your Reel…</h2>
            <p className="text-xs text-muted">Reading your photos, writing the hook and lining up the scenes.</p>
          </div>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-[260px_minmax(0,1fr)]">
          <div className="skeleton aspect-[9/16] rounded-[24px]" />
          <div className="space-y-3"><div className="skeleton h-5 w-40" /><div className="skeleton h-12 w-full" /><div className="skeleton h-12 w-full" /><div className="skeleton h-28 w-full" /></div>
        </div>
      </section>
    );
  }

  return (
    <section className="card overflow-hidden" aria-label="Your Reel is ready">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-gradient-to-r from-brand-500/10 via-brand-500/5 to-transparent px-5 py-5 sm:px-7">
        <div>
          <span className="eyebrow">Your Reel is ready</span>
          <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink">Press play, then change any words</h2>
        </div>
        <Button variant="secondary" size="sm" onClick={onRegenerate} disabled={credits <= 0}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />New script · 1 credit
        </Button>
      </div>

      <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[280px_minmax(0,1fr)] md:gap-8">
        <div>
          <ReelPlayer reel={reel} business={business} autoPlay className="max-w-[280px]" />
          <p className="mx-auto mt-3 max-w-[280px] text-center text-xs text-muted">{reel.media.filter((m) => m.src).length} photo{reel.media.filter((m) => m.src).length === 1 ? '' : 's'} · {scenes.reduce((sum, s) => sum + s.duration, 0)}s</p>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <h3 className="label">Opening line</h3>
            <div className="mt-1.5 flex flex-col gap-2">
              {hookOptions.slice(0, 4).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => onSelectHook(option)}
                  aria-pressed={option === hook}
                  className={cn(
                    'flex items-start justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-[13px] font-semibold leading-snug transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                    option === hook ? 'border-brand-500 bg-brand-50 text-brand-800 dark:bg-white/5 dark:text-brand-100' : 'border-line text-ink hover:border-brand-200',
                  )}
                >
                  <span>{option}</span>
                  {option === hook && <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="label">Words on screen</h3>
            <div className="mt-1.5 space-y-2">
              {scenes.map((scene, index) => (
                <div key={scene.id} className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-500/10 text-[11px] font-extrabold text-brand-700 dark:text-brand-200">{index + 1}</span>
                  <input
                    value={scene.onScreenText}
                    onChange={(event) => onSceneText(index, event.target.value)}
                    maxLength={80}
                    aria-label={`Text on screen for scene ${index + 1}`}
                    className="input py-2 text-[13px]"
                  />
                  <span className="w-8 shrink-0 text-right text-[11px] font-semibold text-muted">{scene.duration}s</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="quick-reel-caption" className="label">Caption</label>
            <textarea id="quick-reel-caption" value={caption} onChange={(event) => onCaption(event.target.value)} rows={4} maxLength={800} className="input mt-1.5 resize-y leading-relaxed" />
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-line bg-surface2/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" onClick={onBack} className="rounded-lg px-1 py-1 text-xs font-bold text-muted hover:text-ink hover:underline">Change photos or details</button>
          <button type="button" onClick={onCustomize} className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-xs font-bold text-muted hover:text-ink hover:underline"><Palette className="h-3.5 w-3.5" aria-hidden="true" />Edit scenes in detail</button>
        </div>
        <Button size="lg" onClick={onContinue}>Review &amp; publish <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
      </div>
    </section>
  );
}
