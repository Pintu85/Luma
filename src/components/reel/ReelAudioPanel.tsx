import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, ExternalLink, Loader2, Mic, Music, Pause, Play, Upload, Volume2, VolumeX, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { cn, errorMessage } from '@/lib/utils';
import { uploadMedia } from '@/services/mediaLibraryApi';
import {
  formatSeconds,
  generateVoiceover,
  listReelAudio,
  playLength,
  playableUrl,
  previewVoice,
  type AudioItem,
  type AudioLibrary,
  type AudioTrackSettings,
  type ReelAudioSettings,
  type ReelAudioStatus,
} from '@/services/reelAudioApi';
import { newRequestId } from '@/services/imageStudioApi';

interface Props {
  status: ReelAudioStatus;
  settings: ReelAudioSettings;
  onChange: (next: ReelAudioSettings) => void;
  /** The scene voiceover lines joined: the default voiceover script. */
  sceneScript: string;
  reelSeconds: number;
  businessId: string | null;
  hasClips: boolean;
  onCredits: (credits: number) => void;
  onToast: (message: string, tone: 'success' | 'error' | 'info') => void;
  /** Seconds into the Reel while the sound preview plays, or null. */
  onPlayhead: (seconds: number | null) => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Plays one file at a time for the lists (voice samples, voiceovers, music). */
function useListPlayer(onError: (message: string) => void) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setPlaying(null);
  }, []);
  useEffect(() => stop, [stop]);

  const play = useCallback(async (key: string, load: () => Promise<{ url: string; owned: boolean } | null>) => {
    if (playing === key) { stop(); return; }
    stop();
    setLoading(key);
    try {
      const source = await load();
      if (!source) { onError('This file cannot be played here.'); return; }
      if (source.owned) objectUrl.current = source.url;
      const el = new Audio(source.url);
      el.onended = () => setPlaying((p) => (p === key ? null : p));
      audio.current = el;
      await el.play();
      setPlaying(key);
    } catch (err) {
      onError(errorMessage(err) || 'The audio could not be played.');
      stop();
    } finally {
      setLoading(null);
    }
  }, [onError, playing, stop]);

  return { play, stop, playing, loading };
}

function PlayButton({ active, busy, label, onClick }: { active: boolean; busy: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`${active ? 'Stop' : 'Play'} ${label}`}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink transition hover:border-brand-300 hover:text-brand-600">
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : active ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function NumberField({ id, label, value, min, max, step = 0.1, onChange, suffix = 's' }: {
  id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[11px] font-semibold text-muted">{label}</label>
      <div className="flex items-center gap-1">
        <input id={id} type="number" inputMode="decimal" className="input h-9 px-2 text-sm" value={Number.isFinite(value) ? value : 0} min={min} max={max} step={step}
          onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || 0)))} />
        <span className="text-[11px] text-muted">{suffix}</span>
      </div>
    </div>
  );
}

/** Volume, start, trim and fades for one track. */
function TrackControls({ prefix, track, onChange, reelSeconds, isMusic }: {
  prefix: string; track: AudioTrackSettings; onChange: (t: AudioTrackSettings) => void; reelSeconds: number; isMusic: boolean;
}) {
  if (!track.item) return null;
  const fileSeconds = track.item.durationSeconds ?? 600;
  const set = (changes: Partial<AudioTrackSettings>) => onChange({ ...track, ...changes });
  const length = playLength(track, reelSeconds);
  return (
    <div className="mt-3 rounded-xl border border-line bg-surface2/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
          <input type="checkbox" checked={track.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          Use in the Reel
        </label>
        <span className="text-[11px] text-muted">Plays {formatSeconds(track.offset)} → {formatSeconds(Math.min(reelSeconds, track.offset + length))}</span>
      </div>
      <div className={cn('mt-3 space-y-3', !track.enabled && 'pointer-events-none opacity-50')}>
        <div>
          <label htmlFor={`${prefix}-volume`} className="mb-1 flex items-center justify-between text-[11px] font-semibold text-muted">
            <span className="inline-flex items-center gap-1">{track.volume === 0 ? <VolumeX className="h-3 w-3" aria-hidden="true" /> : <Volume2 className="h-3 w-3" aria-hidden="true" />}Volume</span>
            <span>{pct(track.volume)}</span>
          </label>
          <input id={`${prefix}-volume`} type="range" min={0} max={2} step={0.05} value={track.volume} onChange={(e) => set({ volume: Number(e.target.value) })} className="w-full accent-brand-600" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <NumberField id={`${prefix}-offset`} label="Starts at" value={track.offset} min={0} max={Math.max(0, reelSeconds - 0.1)} onChange={(v) => set({ offset: v })} />
          <NumberField id={`${prefix}-trim-start`} label="Trim start" value={track.trimStart} min={0} max={Math.max(0, fileSeconds - 0.2)} onChange={(v) => set({ trimStart: v })} />
          <NumberField id={`${prefix}-trim-end`} label="Trim end" value={track.trimEnd ?? fileSeconds} min={0.2} max={fileSeconds} onChange={(v) => set({ trimEnd: v >= fileSeconds ? null : v })} />
          <NumberField id={`${prefix}-fade-out`} label="Fade out" value={track.fadeOut} min={0} max={10} onChange={(v) => set({ fadeOut: v })} />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <NumberField id={`${prefix}-fade-in`} label="Fade in" value={track.fadeIn} min={0} max={10} onChange={(v) => set({ fadeIn: v })} />
          {isMusic && (
            <label className="mt-4 flex items-center gap-2 text-[12.5px] text-ink">
              <input type="checkbox" checked={track.loop} onChange={(e) => set({ loop: e.target.checked })} />
              Repeat until the Reel ends
            </label>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReelAudioPanel({ status, settings, onChange, sceneScript, reelSeconds, businessId, hasClips, onCredits, onToast, onPlayhead }: Props) {
  const [library, setLibrary] = useState<AudioLibrary | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [script, setScript] = useState(sceneScript);
  const [voice, setVoice] = useState(status.voices.find((v) => v.id === 'Kore')?.id ?? status.voices[0]?.id ?? '');
  const [style, setStyle] = useState('friendly');
  const [language, setLanguage] = useState('auto');
  const [generating, setGenerating] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [musicTab, setMusicTab] = useState<'music' | 'uploads'>('music');
  const [uploading, setUploading] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const toastError = useCallback((m: string) => onToast(m, 'error'), [onToast]);
  const player = useListPlayer(toastError);

  const load = useCallback(async () => {
    try {
      setLibrary(await listReelAudio(businessId));
      setLibraryError('');
    } catch (err) {
      setLibraryError(errorMessage(err) || 'Your audio files could not be loaded.');
    }
  }, [businessId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!script.trim()) setScript(sceneScript); }, [sceneScript]); // eslint-disable-line react-hooks/exhaustive-deps

  const canVoice = status.featureIncluded && status.voiceoverConfigured && status.storageAvailable;
  const price = status.creditsPerVoiceover;
  const overLimit = script.length > status.maxScriptLength;

  const setTrack = (key: 'voiceover' | 'music', track: AudioTrackSettings) => onChange({ ...settings, [key]: track });
  const pick = (key: 'voiceover' | 'music', item: AudioItem) =>
    setTrack(key, { ...settings[key], item, enabled: true, trimStart: 0, trimEnd: null });

  const generate = async () => {
    if (!canVoice || generating || script.trim().length < 2 || overLimit) return;
    setGenerating(true);
    setVoiceError('');
    try {
      const result = await generateVoiceover({ text: script, voice, style, language, businessId }, newRequestId());
      onCredits(result.credits);
      pick('voiceover', result.audio);
      onToast(`Voiceover ready. ${result.creditsCharged} credit${result.creditsCharged === 1 ? '' : 's'} used.`, 'success');
      void load();
    } catch (err) {
      setVoiceError(errorMessage(err) || 'The voiceover could not be generated.');
    } finally {
      setGenerating(false);
    }
  };

  const uploadAudio = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > status.maxAudioMb * 1024 * 1024) { onToast(`Audio files can be at most ${status.maxAudioMb} MB.`, 'error'); return; }
    setUploading(0);
    try {
      const result = await uploadMedia(file, file.name, { businessId, onProgress: (f) => setUploading(f) });
      if (result.asset.mediaType !== 'audio') { onToast('That file is not audio.', 'error'); return; }
      await load();
      setMusicTab('uploads');
      onToast(`${result.asset.fileName} uploaded to your Media Library.`, 'success');
    } catch (err) {
      onToast(errorMessage(err) || 'The upload failed.', 'error');
    } finally {
      setUploading(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  // ---------------------------------------------------------------- sound preview (approximate, in the browser)
  const previewRefs = useRef<{ els: HTMLAudioElement[]; timers: number[]; urls: string[]; raf: number | null }>({ els: [], timers: [], urls: [], raf: null });
  const stopPreview = useCallback(() => {
    const p = previewRefs.current;
    p.els.forEach((el) => el.pause());
    p.timers.forEach((t) => window.clearTimeout(t));
    p.urls.forEach((u) => URL.revokeObjectURL(u));
    if (p.raf) cancelAnimationFrame(p.raf);
    previewRefs.current = { els: [], timers: [], urls: [], raf: null };
    setPreviewing(false);
    onPlayhead(null);
  }, [onPlayhead]);
  useEffect(() => stopPreview, [stopPreview]);

  const startPreview = async () => {
    if (previewing) { stopPreview(); return; }
    player.stop();
    const tracks = (['voiceover', 'music'] as const).map((k) => settings[k]).filter((t) => t.enabled && t.item);
    if (tracks.length === 0) { onToast('Pick a voiceover or music first.', 'info'); return; }
    setPreviewing(true);
    const p = previewRefs.current;
    try {
      for (const track of tracks) {
        const url = await playableUrl(track.item!);
        if (!url) continue;
        if (track.item!.previewNeedsAuth) p.urls.push(url);
        const el = new Audio(url);
        el.volume = Math.min(1, track.volume);
        el.loop = track.loop;
        el.preload = 'auto';
        const length = playLength(track, reelSeconds);
        p.els.push(el);
        p.timers.push(window.setTimeout(() => { el.currentTime = track.trimStart; void el.play(); }, track.offset * 1000));
        p.timers.push(window.setTimeout(() => el.pause(), (track.offset + length) * 1000));
      }
      const started = performance.now();
      const tick = () => {
        const t = (performance.now() - started) / 1000;
        if (t >= reelSeconds) { stopPreview(); return; }
        onPlayhead(t);
        p.raf = requestAnimationFrame(tick);
      };
      p.raf = requestAnimationFrame(tick);
    } catch (err) {
      onToast(errorMessage(err) || 'The preview could not start.', 'error');
      stopPreview();
    }
  };

  const itemRow = (item: AudioItem, key: 'voiceover' | 'music') => {
    const selected = settings[key].item?.ref === item.ref;
    return (
      <li key={item.ref} className={cn('flex items-center gap-2.5 rounded-xl border p-2', selected ? 'border-brand-400 bg-brand-50/60 dark:bg-brand-500/10' : 'border-line bg-surface')}>
        <PlayButton label={item.title} active={player.playing === item.ref} busy={player.loading === item.ref}
          onClick={() => void player.play(item.ref, async () => { const url = await playableUrl(item); return url ? { url, owned: item.previewNeedsAuth } : null; })} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-bold text-ink">{item.title}</div>
          <div className="truncate text-[11px] text-muted">
            {[item.artist, item.mood, item.durationSeconds ? formatSeconds(item.durationSeconds) : null].filter(Boolean).join(' · ')}
          </div>
          {item.licenseName && (
            <div className="truncate text-[10.5px] text-muted">
              Licence: {item.licenseUrl ? <a href={item.licenseUrl} target="_blank" rel="noreferrer noopener" className="text-brand-600 hover:underline">{item.licenseName}<ExternalLink className="ml-0.5 inline h-2.5 w-2.5" aria-hidden="true" /></a> : item.licenseName}
              {item.attribution ? ` · Credit: ${item.attribution}` : ''}
            </div>
          )}
        </div>
        <Button size="sm" variant={selected ? 'primary' : 'secondary'} onClick={() => pick(key, item)}>{selected ? 'Selected' : 'Use'}</Button>
      </li>
    );
  };

  return (
    <section className="card p-5 sm:p-6" aria-label="Audio">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink"><AudioLines className="h-4 w-4" aria-hidden="true" />Sound</h2>
          <p className="mt-0.5 text-xs text-muted">Add an AI voiceover, background music or the clips' own sound. Without any, the Reel exports silent.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void startPreview()}>
          {previewing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
          {previewing ? 'Stop' : 'Preview sound'}
        </Button>
      </div>
      {libraryError && <p role="alert" className="mb-3 text-xs text-rose-600">{libraryError}</p>}

      {/* Voiceover */}
      <div className="rounded-2xl border border-line p-4">
        <h3 className="flex items-center gap-2 text-[13px] font-bold text-ink"><Mic className="h-4 w-4" aria-hidden="true" />AI voiceover</h3>
        {!status.featureIncluded ? (
          <p className="mt-2 text-xs text-muted">Your plan does not include AI voiceovers. Upgrade on the Billing page.</p>
        ) : !status.voiceoverConfigured ? (
          <p className="mt-2 text-xs text-muted">AI voiceovers are not set up on the server yet. You can still upload your own voice recording below.</p>
        ) : null}
        <div className={cn('mt-3 space-y-3', !canVoice && 'opacity-60')}>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="vo-script" className="text-[11px] font-semibold text-muted">Script</label>
              <button type="button" className="text-[11px] font-bold text-brand-600 hover:underline" onClick={() => setScript(sceneScript)}>Use scene lines</button>
            </div>
            <textarea id="vo-script" rows={4} className="input resize-y text-sm" value={script} onChange={(e) => setScript(e.target.value)} disabled={!canVoice} />
            <p className={cn('mt-1 text-[11px]', overLimit ? 'text-rose-600' : 'text-muted')}>{script.length} / {status.maxScriptLength} characters. The language is detected from the script.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <label htmlFor="vo-voice" className="mb-1 block text-[11px] font-semibold text-muted">Voice</label>
              <div className="flex gap-1.5">
                <Select id="vo-voice" value={voice} onChange={(e) => setVoice(e.target.value)} disabled={!canVoice}>
                  {status.voices.map((v) => <option key={v.id} value={v.id}>{v.id} · {v.description}</option>)}
                </Select>
                <PlayButton label={`${voice} sample`} active={player.playing === `voice:${voice}`} busy={player.loading === `voice:${voice}`}
                  onClick={() => void player.play(`voice:${voice}`, async () => ({ url: URL.createObjectURL(await previewVoice(voice)), owned: true }))} />
              </div>
            </div>
            <div>
              <label htmlFor="vo-style" className="mb-1 block text-[11px] font-semibold text-muted">Speaking style</label>
              <Select id="vo-style" value={style} onChange={(e) => setStyle(e.target.value)} disabled={!canVoice}>
                {status.styles.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="vo-language" className="mb-1 block text-[11px] font-semibold text-muted">Language</label>
              <Select id="vo-language" value={language} onChange={(e) => setLanguage(e.target.value)} disabled={!canVoice}>
                {status.languages.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </Select>
            </div>
          </div>
          {voiceError && <p role="alert" className="text-xs text-rose-600">{voiceError}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void generate()} loading={generating} disabled={!canVoice || script.trim().length < 2 || overLimit}>
              <Wand2 className="h-4 w-4" aria-hidden="true" />
              {settings.voiceover.item?.source === 'voiceover' ? 'Generate again' : 'Generate voiceover'} · {price} credit{price === 1 ? '' : 's'}
            </Button>
            <span className="text-[11px] text-muted">You have {status.credits} credits. You are only charged when a voiceover is saved.</span>
          </div>
          <p className="text-[11px] text-muted">{status.notice}</p>
        </div>

        {library && (library.voiceovers.length > 0 || library.uploads.length > 0) && (
          <div className="mt-4">
            <div className="mb-1.5 text-[11px] font-semibold text-muted">Your voiceovers and recordings</div>
            <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {[...library.voiceovers, ...library.uploads].map((item) => itemRow(item, 'voiceover'))}
            </ul>
          </div>
        )}
        <TrackControls prefix="vo" track={settings.voiceover} onChange={(t) => setTrack('voiceover', t)} reelSeconds={reelSeconds} isMusic={false} />
      </div>

      {/* Music */}
      <div className="mt-4 rounded-2xl border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[13px] font-bold text-ink"><Music className="h-4 w-4" aria-hidden="true" />Background music</h3>
          <div className="flex items-center gap-2">
            <input ref={fileInput} id="reel-audio-upload" type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac" className="sr-only" onChange={(e) => void uploadAudio(e.target.files?.[0])} />
            <label htmlFor="reel-audio-upload" className={cn('inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-brand-300', (uploading !== null || !status.storageAvailable) && 'pointer-events-none opacity-55')}>
              {uploading !== null ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />}
              {uploading !== null ? `Uploading ${Math.round(uploading * 100)}%` : 'Upload audio'}
            </label>
          </div>
        </div>
        <p className="mt-1 text-[11px] text-muted">Use only music you have the rights to. Licensed tracks below were added by Luma with their licence.</p>
        <div className="mt-3 flex gap-1" role="tablist">
          {(['music', 'uploads'] as const).map((tab) => (
            <button key={tab} type="button" role="tab" aria-selected={musicTab === tab} onClick={() => setMusicTab(tab)}
              className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold', musicTab === tab ? 'bg-brand-600 text-white' : 'bg-surface2 text-muted hover:text-ink')}>
              {tab === 'music' ? `Licensed music (${library?.music.length ?? 0})` : `My uploads (${library?.uploads.length ?? 0})`}
            </button>
          ))}
        </div>
        <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {!library ? <li className="text-xs text-muted">Loading…</li>
            : (musicTab === 'music' ? library.music : library.uploads).length === 0
              ? <li className="text-xs text-muted">{musicTab === 'music' ? 'No licensed tracks have been added yet. Upload your own audio instead.' : 'No uploaded audio yet.'}</li>
              : (musicTab === 'music' ? library.music : library.uploads).map((item) => itemRow(item, 'music'))}
        </ul>
        <TrackControls prefix="music" track={settings.music} onChange={(t) => setTrack('music', t)} reelSeconds={reelSeconds} isMusic />
      </div>

      {/* Clip sound */}
      <div className="mt-4 rounded-2xl border border-line p-4">
        <label className={cn('flex items-center gap-2 text-[13px] font-bold text-ink', !hasClips && 'opacity-55')}>
          <input type="checkbox" checked={settings.keepClipAudio && hasClips} disabled={!hasClips} onChange={(e) => onChange({ ...settings, keepClipAudio: e.target.checked })} />
          Keep the video clips' own sound
        </label>
        <p className="mt-1 text-[11px] text-muted">{hasClips ? 'Off mutes the clips. Scenes without a clip stay quiet.' : 'Add an uploaded video clip to use its sound.'}</p>
        {settings.keepClipAudio && hasClips && (
          <div className="mt-2">
            <label htmlFor="clip-volume" className="mb-1 flex justify-between text-[11px] font-semibold text-muted"><span>Clip volume</span><span>{pct(settings.clipVolume)}</span></label>
            <input id="clip-volume" type="range" min={0} max={2} step={0.05} value={settings.clipVolume} onChange={(e) => onChange({ ...settings, clipVolume: Number(e.target.value) })} className="w-full accent-brand-600" />
          </div>
        )}
      </div>
      <p className="help">The sound preview plays in your browser and is close to, but not exactly, the exported mix.</p>
    </section>
  );
}
