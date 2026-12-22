import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareText, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import type { ContentPost, Reel } from '@/types';

export interface RefineOption {
  label: string;
  /** The instruction sent to the AI. */
  instruction: string;
}

export const POST_REFINE_OPTIONS: RefineOption[] = [
  { label: 'Shorter', instruction: 'Make the captions noticeably shorter, about half the length.' },
  { label: 'More premium', instruction: 'Make it feel more premium and refined: calmer words, fewer exclamation marks.' },
  { label: 'More fun', instruction: 'Make it more playful and fun, with a lighter voice.' },
  { label: 'More urgent', instruction: 'Add gentle urgency to act now, without inventing deadlines, stock levels or offers.' },
  { label: 'Simpler words', instruction: 'Use simpler, everyday words and shorter sentences.' },
  { label: 'Hinglish', instruction: 'Write in Hinglish: Hindi words in Roman script mixed naturally with English, the way Indian Instagram users write.' },
];

export const REEL_REFINE_OPTIONS: RefineOption[] = [
  { label: 'Punchier hook', instruction: 'Make the hook and the first scene much punchier and more scroll-stopping.' },
  { label: 'Shorter voiceover', instruction: 'Cut the voiceover to about half the words; let on-screen text carry more.' },
  { label: 'More energetic', instruction: 'Make it faster and more energetic: quicker cuts and livelier lines.' },
  { label: 'Calm & premium', instruction: 'Make it calm and premium: slower shots, elegant words, softer music.' },
  { label: 'More close-ups', instruction: 'Use more product close-up shots and fewer wide shots.' },
  { label: 'Hinglish', instruction: 'Write the on-screen text, voiceover and caption in Hinglish: Hindi words in Roman script mixed naturally with English.' },
];

const MAX_FEEDBACK = 300;

/** How many saved captions the server can learn the brand voice from (it uses up to 3). */
export function approvedCaptionCount(businessId: string, items: Array<ContentPost | Reel>): number {
  const approved = items.filter(
    (item) => item.businessId === businessId && (item.status === 'scheduled' || item.status === 'published') && item.caption.trim().length >= 20,
  );
  return Math.min(3, new Set(approved.map((item) => item.caption.trim())).size);
}

/**
 * "Not quite right?" panel: one-tap changes or a typed request. The AI gets the current
 * version and the change, so the owner steers the result instead of rolling the dice again.
 */
export function RefinePanel({
  options,
  onRefine,
  busy,
  disabled,
  voiceCount,
  voiceEnabled,
}: {
  options: RefineOption[];
  onRefine: (instruction: string) => void;
  busy: boolean;
  disabled: boolean;
  voiceCount: number;
  voiceEnabled: boolean;
}) {
  const [text, setText] = useState('');
  const clean = text.trim();

  const submit = () => {
    if (!clean || busy || disabled) return;
    onRefine(clean);
    setText('');
  };

  return (
    <section className="card p-5 sm:p-6" aria-label="Refine with feedback">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
          <Wand2 className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[15px] font-bold text-ink">Not quite right? Tell Luma what to change</h2>
          <p className="text-xs text-muted">Luma rewrites this version with your change. Each refine uses 1 AI credit.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            onClick={() => onRefine(option.instruction)}
            disabled={busy || disabled}
            title={option.instruction}
            className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:hover:bg-brand-500/10"
          >
            {option.label}
          </button>
        ))}
      </div>

      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="relative flex-1">
          <MessageSquareText className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_FEEDBACK))}
            placeholder="e.g. Mention free delivery in Pune and sound less salesy"
            aria-label="Describe the change you want"
            className="input pl-9 text-[13px]"
          />
        </div>
        <Button type="submit" variant="secondary" loading={busy} disabled={!clean || disabled}>
          Refine
        </Button>
      </form>

      <p className={cn('mt-3 text-[11.5px]', voiceEnabled && voiceCount > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted')}>
        {!voiceEnabled ? (
          <>Brand voice learning is off. <Link to="/settings" className="font-bold hover:underline">Turn it on in Settings</Link>.</>
        ) : voiceCount > 0 ? (
          <>Matching your brand voice from {voiceCount} approved caption{voiceCount === 1 ? '' : 's'}.</>
        ) : (
          <>Schedule or publish a few posts and Luma will learn to write in your brand voice.</>
        )}
      </p>
    </section>
  );
}
