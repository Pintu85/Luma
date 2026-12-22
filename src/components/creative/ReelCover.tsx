import { Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Reel } from '@/types';

/** Lightweight cover art for reel cards, calendar lists and previews. */
export function ReelCover({ reel, className, showBadges = true }: { reel: Reel; className?: string; showBadges?: boolean }) {
  const cover = reel.media.find((item) => item.kind === 'image' && item.src)?.src ?? null;
  return (
    <div
      className={cn('relative flex h-full w-full flex-col justify-between overflow-hidden text-white', className)}
      style={{ background: reel.coverGradient }}
    >
      {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/35" />
      {showBadges ? (
        <div className="relative z-10 flex items-center justify-between p-3">
          <span className="rounded-full bg-black/35 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] backdrop-blur-sm">
            Reel
          </span>
          <span className="rounded-full bg-white/15 px-2 py-1 text-[10px] font-bold backdrop-blur-sm">{reel.duration}s</span>
        </div>
      ) : (
        <div className="h-8" aria-hidden="true" />
      )}
      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-white/20 backdrop-blur-md">
          <Play className="ml-0.5 h-4 w-4 fill-white text-white" aria-hidden="true" />
        </span>
      </div>
      <div className="relative z-10 p-3">
        <p className="line-clamp-2 text-[13px] font-bold leading-snug drop-shadow-sm">{reel.title}</p>
        <p className="mt-1 line-clamp-1 text-[11px] text-white/70">{reel.style} · {reel.category}</p>
      </div>
    </div>
  );
}
