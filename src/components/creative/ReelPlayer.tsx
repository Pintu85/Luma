import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Heart, MessageCircle, Pause, Play, Send, Volume2 } from 'lucide-react';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { InstagramPreviewCard } from '@/components/creative/InstagramPreviewCard';
import { cn, instagramHandle } from '@/lib/utils';
import type { Business, Reel, ReelScene } from '@/types';

const FALLBACK_SCENE: ReelScene = {
  id: 'scene-empty',
  label: 'Preview',
  onScreenText: 'Your Reel preview appears here',
  voiceover: '',
  visual: 'Generate a script to see your scenes.',
  duration: 4,
};

export interface ReelPlayerProps {
  reel: Reel;
  business: Business;
  autoPlay?: boolean;
  className?: string;
}

/**
 * Simulated vertical Reel preview. It plays through the storyboard scenes as a
 * slide-style preview; no real video is generated or rendered.
 */
export function ReelPlayer({ reel, business, autoPlay = false, className }: ReelPlayerProps) {
  const scenes = reel.scenes.length > 0 ? reel.scenes : [FALLBACK_SCENE];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);

  useEffect(() => {
    setIndex(0);
    setPlaying(autoPlay);
  }, [reel.id, autoPlay]);

  // Keep the scene index valid when scenes are edited or removed.
  useEffect(() => {
    if (index >= scenes.length) setIndex(0);
  }, [index, scenes.length]);

  useEffect(() => {
    if (!playing) return;
    const current = scenes[index] ?? FALLBACK_SCENE;
    const ms = Math.max(1500, current.duration * 1000);
    const timer = window.setTimeout(() => setIndex((previous) => (previous + 1) % scenes.length), ms);
    return () => window.clearTimeout(timer);
  }, [playing, index, scenes]);

  const scene = scenes[index] ?? FALLBACK_SCENE;
  const imageMedia = reel.media.filter((item) => item.kind === 'image' && item.src);
  const sceneImage = imageMedia.length > 0 ? imageMedia[index % imageMedia.length].src : null;
  const handle = instagramHandle(business.instagram) || 'yourbrand';
  const isFirst = index === 0;

  return (
    <div
      className={cn(
        'relative isolate mx-auto w-full overflow-hidden rounded-[28px] bg-[#0e0c1c] text-white shadow-lift ring-1 ring-black/10',
        className,
      )}
      style={{ aspectRatio: '9 / 16', containerType: 'inline-size' }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${index}-${sceneImage ?? 'gradient'}`}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.035 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          {sceneImage ? (
            <img src={sceneImage} alt="" className="reel-kenburns h-full w-full object-cover" draggable={false} />
          ) : (
            <div className="h-full w-full" style={{ background: reel.coverGradient }}>
              <div
                className="absolute inset-0 opacity-40"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 20% 20%, rgba(255,255,255,.32), transparent 34%), radial-gradient(circle at 80% 70%, rgba(255,255,255,.2), transparent 36%)',
                }}
              />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/90" />
        </motion.div>
      </AnimatePresence>

      {/* story progress bars */}
      <div className="absolute inset-x-0 top-0 z-30 flex gap-[1.2cqw] px-[3.8cqw] pt-[3.8cqw]">
        {scenes.map((item, sceneIndex) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setIndex(sceneIndex)}
            aria-label={`Play scene ${sceneIndex + 1}: ${item.label}`}
            className="h-[2.2cqw] min-h-[3px] flex-1 overflow-hidden rounded-full bg-white/30 text-left transition hover:bg-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span
              className="block h-full rounded-full bg-white transition-all duration-300"
              style={{
                width: sceneIndex < index ? '100%' : sceneIndex === index ? (playing ? '100%' : '42%') : '0%',
              }}
            />
          </button>
        ))}
      </div>

      {/* top account row */}
      <div className="absolute inset-x-0 top-[9cqw] z-30 flex items-center justify-between gap-[2cqw] px-[4.4cqw]">
        <div className="flex min-w-0 items-center gap-[2.2cqw]">
          <BusinessAvatar business={business} size="sm" className="!h-[8.4cqw] !w-[8.4cqw] !rounded-full !text-[2.8cqw]" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[3.4cqw] font-bold drop-shadow">@{handle}</div>
            <div className="truncate text-[2.6cqw] text-white/70">{business.location.split(',')[0]}</div>
          </div>
        </div>
        <span className="flex h-[7.4cqw] w-[7.4cqw] shrink-0 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm">
          <Volume2 className="h-[3.8cqw] w-[3.8cqw]" aria-hidden="true" />
        </span>
      </div>

      {/* scene label */}
      <div className="absolute left-[4.4cqw] top-[22cqw] z-30 flex items-center gap-[1.6cqw]">
        <span className="rounded-full bg-white/15 px-[2.6cqw] py-[1.2cqw] text-[2.5cqw] font-bold uppercase tracking-[0.14em] backdrop-blur-md">
          {isFirst ? 'Opening hook' : `Scene ${index + 1} · ${scene.label}`}
        </span>
      </div>

      {/* paused centre button */}
      {!playing && (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="absolute inset-0 z-20 flex items-center justify-center focus-visible:outline-none"
          aria-label="Play reel preview"
        >
          <span className="flex h-[17cqw] w-[17cqw] items-center justify-center rounded-full border border-white/30 bg-black/35 backdrop-blur-md transition hover:scale-105 hover:bg-black/50">
            <Play className="ml-[1cqw] h-[7cqw] w-[7cqw] fill-white text-white" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* bottom content */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex flex-col gap-[2.4cqw] px-[4.6cqw] pb-[4.6cqw] pt-[8cqw]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={scene.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-[2cqw]"
          >
            <p className="text-balance text-[7.2cqw] font-extrabold leading-[1.04] tracking-[-0.035em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
              {scene.onScreenText}
            </p>
            {scene.voiceover && (
              <p className="line-clamp-2 text-[2.9cqw] leading-[1.45] text-white/75">{scene.voiceover}</p>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="flex items-end justify-between gap-[2.4cqw]">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-[1.4cqw] text-[3cqw] font-bold">
              <Heart className="h-[3.9cqw] w-[3.9cqw] fill-rose-500 text-rose-500" aria-hidden="true" />
              <MessageCircle className="h-[3.9cqw] w-[3.9cqw]" aria-hidden="true" />
              <Send className="h-[3.9cqw] w-[3.9cqw]" aria-hidden="true" />
              <Bookmark className="ml-auto h-[3.9cqw] w-[3.9cqw]" aria-hidden="true" />
            </div>
            <p className="mt-[1.8cqw] line-clamp-2 text-[2.75cqw] leading-[1.45] text-white/85">
              <span className="mr-[1.2cqw] font-bold text-white">@{handle}</span>
              {reel.caption || reel.topic}
            </p>
            <div className="mt-[1.8cqw] flex items-center gap-[1.2cqw] text-[2.5cqw] text-white/70">
              <span className="flex h-[2.4cqw] w-[2.4cqw] items-end justify-center gap-[0.4cqw]" aria-hidden="true">
                <span className="h-[1.2cqw] w-[0.5cqw] rounded-sm bg-white/80" />
                <span className="h-[2.2cqw] w-[0.5cqw] rounded-sm bg-white/80" />
                <span className="h-[1.6cqw] w-[0.5cqw] rounded-sm bg-white/80" />
              </span>
              <span className="line-clamp-1">{reel.music || 'Original audio'}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPlaying((previous) => !previous)}
            className="flex h-[10.4cqw] w-[10.4cqw] shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={playing ? 'Pause reel preview' : 'Play reel preview'}
          >
            {playing ? (
              <Pause className="h-[4.4cqw] w-[4.4cqw] fill-white text-white" aria-hidden="true" />
            ) : (
              <Play className="ml-[0.6cqw] h-[4.4cqw] w-[4.4cqw] fill-white text-white" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export { InstagramPreviewCard };
