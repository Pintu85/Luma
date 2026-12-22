import { Captions, Film, Mic, Music } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatSeconds, playLength, type ReelAudioSettings } from '@/services/reelAudioApi';

interface Props {
  scenes: { id: string; label: string; duration: number }[];
  /** Which scenes have a video clip (their sound can be kept). */
  clipScenes: boolean[];
  reelSeconds: number;
  audio: ReelAudioSettings;
  playhead: number | null;
}

const pct = (value: number, total: number) => `${Math.max(0, Math.min(100, (value / Math.max(0.1, total)) * 100))}%`;

/** The four tracks of the Reel on one time scale: video, voiceover, music and subtitles. */
export function ReelAudioTimeline({ scenes, clipScenes, reelSeconds, audio, playhead }: Props) {
  const rows: { key: string; label: string; icon: typeof Film; content: React.ReactNode }[] = [];

  let t = 0;
  rows.push({
    key: 'video', label: 'Video', icon: Film,
    content: scenes.map((scene, i) => {
      const left = t;
      t += scene.duration;
      const withSound = audio.keepClipAudio && clipScenes[i];
      return (
        <div key={scene.id} title={`${scene.label} · ${scene.duration}s${clipScenes[i] ? (withSound ? ' · clip sound on' : ' · clip muted') : ''}`}
          className={cn('absolute inset-y-1 overflow-hidden rounded-md border border-white/40 px-1.5 text-[10px] font-semibold leading-[22px] text-white',
            clipScenes[i] ? 'bg-slate-700' : 'bg-slate-500')}
          style={{ left: pct(left, reelSeconds), width: pct(scene.duration, reelSeconds) }}>
          <span className="truncate">{i + 1}. {scene.label}{withSound ? ' ♪' : ''}</span>
        </div>
      );
    }),
  });

  for (const [key, label, icon, color] of [['voiceover', 'Voice', Mic, 'bg-brand-500'], ['music', 'Music', Music, 'bg-fuchsia-500']] as const) {
    const track = audio[key];
    const length = playLength(track, reelSeconds);
    rows.push({
      key, label, icon,
      content: track.item ? (
        <div title={`${track.item.title} · ${formatSeconds(track.offset)} → ${formatSeconds(track.offset + length)} · ${Math.round(track.volume * 100)}%`}
          className={cn('absolute inset-y-1 overflow-hidden rounded-md px-1.5 text-[10px] font-semibold leading-[22px] text-white', color, !track.enabled && 'opacity-30')}
          style={{ left: pct(track.offset, reelSeconds), width: pct(length, reelSeconds) }}>
          <span className="truncate">{track.item.title}{track.loop && key === 'music' ? ' ↻' : ''}</span>
        </div>
      ) : <span className="absolute inset-0 flex items-center px-2 text-[10.5px] text-muted">None</span>,
    });
  }

  const subs = audio.subtitles;
  rows.push({
    key: 'subtitles', label: 'Subtitles', icon: Captions,
    content: subs.cues.length > 0 ? subs.cues.map((cue, i) => (
      <div key={i} title={`${formatSeconds(cue.start)}–${formatSeconds(cue.end)} · ${cue.text}`}
        className={cn('absolute inset-y-1.5 rounded bg-amber-400/90', !subs.enabled && 'opacity-30')}
        style={{ left: pct(cue.start, reelSeconds), width: pct(cue.end - cue.start, reelSeconds) }} />
    )) : <span className="absolute inset-0 flex items-center px-2 text-[10.5px] text-muted">None</span>,
  });

  return (
    <div className="mt-5" aria-label="Audio timeline">
      <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold text-muted">
        <span>Tracks</span>
        <span>0:00 – {formatSeconds(reelSeconds)}</span>
      </div>
      <div className="space-y-1.5">
        {rows.map(({ key, label, icon: Icon, content }) => (
          <div key={key} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}</span>
            <div className="relative h-8 rounded-lg bg-surface2">
              {content}
              {playhead !== null && <div className="absolute inset-y-0 w-0.5 bg-rose-500" style={{ left: pct(playhead, reelSeconds) }} aria-hidden="true" />}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
