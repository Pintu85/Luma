import { useMemo, useState } from 'react';
import { Captions, Download, Plus, Save, Trash2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { cn, errorMessage } from '@/lib/utils';
import {
  downloadSrt,
  generateScriptSubtitles,
  playLength,
  transcribeSubtitles,
  updateSubtitles,
  type ReelAudioSettings,
  type ReelAudioStatus,
  type SubtitleCue,
  type SubtitleSettings,
  type SubtitleTrack,
} from '@/services/reelAudioApi';

/** A file that can be transcribed, and where its sound starts on the Reel timeline. */
export interface TranscriptionSource {
  assetId: string;
  label: string;
  /** Add this to the file's times to get Reel times. */
  shift: number;
}

interface Props {
  status: ReelAudioStatus;
  audio: ReelAudioSettings;
  onChange: (next: SubtitleSettings) => void;
  script: string;
  reelSeconds: number;
  businessId: string | null;
  sources: TranscriptionSource[];
  onCredits: (credits: number) => void;
  onToast: (message: string, tone: 'success' | 'error' | 'info') => void;
}

const FONT_LABELS: Record<string, string> = { sans: 'Clean', 'sans-bold': 'Bold', classic: 'Classic serif' };
const BACKGROUND_LABELS: Record<string, string> = { none: 'Shadow only', box: 'Dark box', outline: 'Outline' };
const POSITION_LABELS: Record<string, string> = { bottom: 'Bottom', middle: 'Middle', top: 'Top' };
const SIZE_LABELS: Record<string, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Shifts transcribed cues onto the Reel timeline and drops the parts outside it. */
export function placeCues(cues: SubtitleCue[], shift: number, reelSeconds: number): SubtitleCue[] {
  return cues
    .map((c) => ({ start: round1(Math.max(0, c.start + shift)), end: round1(Math.min(reelSeconds, c.end + shift)), text: c.text }))
    .filter((c) => c.end - c.start >= 0.2 && c.start < reelSeconds);
}

export function ReelSubtitlePanel({ status, audio, onChange, script, reelSeconds, businessId, sources, onCredits, onToast }: Props) {
  const subs = audio.subtitles;
  const [busy, setBusy] = useState<'script' | 'speech' | 'save' | 'srt' | null>(null);
  const [error, setError] = useState('');
  const [sourceId, setSourceId] = useState(sources[0]?.assetId ?? '');
  const [language, setLanguage] = useState('auto');
  const [dirty, setDirty] = useState(false);
  const source = sources.find((s) => s.assetId === sourceId) ?? sources[0];
  const canTranscribe = status.featureIncluded && status.transcriptionConfigured && Boolean(source);
  const speechPrice = status.creditsPerTranscription;

  const set = (changes: Partial<SubtitleSettings>, markDirty = true) => {
    onChange({ ...subs, ...changes });
    if (markDirty) setDirty(true);
  };
  const adopt = (track: SubtitleTrack, cues: SubtitleCue[]) => {
    onChange({ enabled: true, track, cues, style: track.style });
    setDirty(false);
  };

  const fromScript = async () => {
    if (!script.trim()) { setError('There is no script yet. Write scene lines or a voiceover script first.'); return; }
    setBusy('script');
    setError('');
    try {
      const vo = audio.voiceover;
      const useVoice = vo.enabled && vo.item;
      const duration = useVoice ? Math.max(1, playLength(vo, reelSeconds)) : reelSeconds;
      const result = await generateScriptSubtitles({ script, durationSeconds: duration, offset: useVoice ? vo.offset : 0, businessId, style: subs.style });
      adopt(result.track, result.track.cues);
      onToast('Subtitles made from the script. Their timing is estimated: check it against the voice.', 'success');
    } catch (err) {
      setError(errorMessage(err) || 'Subtitles could not be made.');
    } finally {
      setBusy(null);
    }
  };

  const fromSpeech = async () => {
    if (!source) return;
    setBusy('speech');
    setError('');
    try {
      const result = await transcribeSubtitles({ assetId: source.assetId, language, businessId, style: subs.style });
      onCredits(result.credits);
      const placed = placeCues(result.track.cues, source.shift, reelSeconds);
      adopt(result.track, placed);
      if (placed.length !== result.track.cues.length || source.shift !== 0) setDirty(true);
      onToast(`Transcribed ${placed.length} subtitle line${placed.length === 1 ? '' : 's'}.${result.creditsCharged ? ` ${result.creditsCharged} credit used.` : ''}`, 'success');
    } catch (err) {
      setError(errorMessage(err) || 'The file could not be transcribed.');
    } finally {
      setBusy(null);
    }
  };

  const save = async (): Promise<SubtitleTrack | null> => {
    if (!subs.track) return null;
    setBusy('save');
    setError('');
    try {
      const track = await updateSubtitles(subs.track.id, { cues: subs.cues, style: subs.style });
      onChange({ ...subs, track, cues: track.cues, style: track.style });
      setDirty(false);
      return track;
    } catch (err) {
      setError(errorMessage(err) || 'The subtitles could not be saved.');
      return null;
    } finally {
      setBusy((b) => (b === 'save' ? null : b));
    }
  };

  const srt = async () => {
    const track = dirty ? await save() : subs.track;
    if (!track) return;
    setBusy('srt');
    try {
      const blob = await downloadSrt(track.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'reel-subtitles.srt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(errorMessage(err) || 'The SRT file could not be downloaded.');
    } finally {
      setBusy(null);
    }
  };

  const updateCue = (index: number, changes: Partial<SubtitleCue>) =>
    set({ cues: subs.cues.map((c, i) => (i === index ? { ...c, ...changes } : c)) });
  const addCue = () => {
    const last = subs.cues[subs.cues.length - 1];
    const start = last ? Math.min(reelSeconds - 0.5, last.end) : 0;
    set({ cues: [...subs.cues, { start: round1(start), end: round1(Math.min(reelSeconds, start + 2)), text: 'New line' }] });
  };

  const problems = useMemo(() => subs.cues.map((c) => {
    if (!c.text.trim()) return 'Empty text';
    if (c.text.length > 120) return 'Over 120 characters';
    if (c.end - c.start < 0.2) return 'Ends before it starts';
    if (c.start >= reelSeconds) return 'After the Reel ends';
    return '';
  }), [subs.cues, reelSeconds]);

  const previewStyle = subs.style;
  const sample = subs.cues[0]?.text ?? 'Your subtitles appear here';

  return (
    <section className="card p-5 sm:p-6" aria-label="Subtitles">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink"><Captions className="h-4 w-4" aria-hidden="true" />Subtitles</h2>
          <p className="mt-0.5 text-xs text-muted">Burned into the exported video. Make them from the script (free) or from real speech ({speechPrice} credit).</p>
        </div>
        <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
          <input type="checkbox" checked={subs.enabled} onChange={(e) => set({ enabled: e.target.checked }, false)} />
          Show subtitles
        </label>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-line p-3">
          <div className="text-[12.5px] font-bold text-ink">From the script</div>
          <p className="mt-0.5 text-[11px] text-muted">Splits the script into lines spread over the voiceover (or the whole Reel). Timing is estimated, not matched to the speech.</p>
          <Button className="mt-2" size="sm" variant="secondary" loading={busy === 'script'} onClick={() => void fromScript()}><Wand2 className="h-3.5 w-3.5" aria-hidden="true" />Make from script · free</Button>
        </div>
        <div className="rounded-2xl border border-line p-3">
          <div className="text-[12.5px] font-bold text-ink">From speech</div>
          <p className="mt-0.5 text-[11px] text-muted">
            {!status.transcriptionConfigured ? 'Speech-to-text is not set up on the server yet.'
              : !status.featureIncluded ? 'Your plan does not include transcription.'
                : sources.length === 0 ? 'Pick a voiceover or add a video clip from your Media Library first.'
                  : `Transcribes the real speech with timings (up to ${Math.round(status.maxTranscriptionSeconds / 60)} minutes).`}
          </p>
          {sources.length > 0 && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <div className="min-w-[10rem] flex-1">
                <label htmlFor="stt-source" className="mb-1 block text-[11px] font-semibold text-muted">File</label>
                <Select id="stt-source" value={source?.assetId ?? ''} onChange={(e) => setSourceId(e.target.value)}>
                  {sources.map((s) => <option key={s.assetId} value={s.assetId}>{s.label}</option>)}
                </Select>
              </div>
              <div className="w-36">
                <label htmlFor="stt-language" className="mb-1 block text-[11px] font-semibold text-muted">Language</label>
                <Select id="stt-language" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {status.languages.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </Select>
              </div>
              <Button size="sm" loading={busy === 'speech'} disabled={!canTranscribe} onClick={() => void fromSpeech()}>Transcribe · {speechPrice} credit{speechPrice === 1 ? '' : 's'}</Button>
            </div>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-rose-600">{error}</p>}

      {subs.track && (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_200px]">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted">
                  {subs.cues.length} line{subs.cues.length === 1 ? '' : 's'} · {subs.track.timingEstimated ? 'estimated timing' : 'timed from speech'}
                </span>
                <button type="button" onClick={addCue} className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 hover:underline"><Plus className="h-3 w-3" aria-hidden="true" />Add line</button>
              </div>
              <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {subs.cues.map((cue, i) => (
                  <li key={i} className={cn('grid grid-cols-[4.5rem_4.5rem_minmax(0,1fr)_2rem] items-center gap-1.5', problems[i] && 'rounded-lg ring-1 ring-rose-300')}>
                    <input aria-label={`Line ${i + 1} start`} type="number" step={0.1} min={0} max={reelSeconds} className="input h-8 px-1.5 text-xs" value={cue.start} onChange={(e) => updateCue(i, { start: Number(e.target.value) || 0 })} />
                    <input aria-label={`Line ${i + 1} end`} type="number" step={0.1} min={0} max={reelSeconds} className="input h-8 px-1.5 text-xs" value={cue.end} onChange={(e) => updateCue(i, { end: Number(e.target.value) || 0 })} />
                    <input aria-label={`Line ${i + 1} text`} maxLength={120} className="input h-8 px-2 text-xs" value={cue.text} title={problems[i] || undefined} onChange={(e) => updateCue(i, { text: e.target.value })} />
                    <button type="button" aria-label={`Delete line ${i + 1}`} onClick={() => set({ cues: subs.cues.filter((_, j) => j !== i) })} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-rose-500/10 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                  </li>
                ))}
              </ul>
              {problems.some(Boolean) && <p className="mt-1 text-[11px] text-rose-600">Fix the highlighted lines: {problems.filter(Boolean)[0]}.</p>}
            </div>

            {/* Style preview: an approximate 9:16 frame */}
            <div>
              <div className="relative mx-auto aspect-[9/16] w-full max-w-[180px] overflow-hidden rounded-xl bg-gradient-to-b from-slate-600 to-slate-900">
                <div className={cn('absolute inset-x-2 text-center leading-tight',
                  previewStyle.position === 'top' ? 'top-[11%]' : previewStyle.position === 'middle' ? 'top-1/2 -translate-y-1/2' : 'bottom-[16%]')}>
                  <span
                    className={cn('inline px-1 py-0.5 [box-decoration-break:clone]', previewStyle.background === 'box' && 'bg-black/60')}
                    style={{
                      color: previewStyle.color,
                      fontFamily: previewStyle.font === 'classic' ? 'Georgia, serif' : 'Segoe UI, Arial, sans-serif',
                      fontWeight: previewStyle.font === 'sans-bold' ? 800 : 500,
                      fontSize: previewStyle.size === 'small' ? 9 : previewStyle.size === 'large' ? 14 : 11,
                      textShadow: previewStyle.background === 'outline' ? '0 0 2px #000, 0 0 2px #000, 0 0 2px #000' : previewStyle.background === 'none' ? '1px 1px 2px rgba(0,0,0,.7)' : undefined,
                    }}
                  >{sample}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div>
              <label htmlFor="sub-font" className="mb-1 block text-[11px] font-semibold text-muted">Font</label>
              <Select id="sub-font" value={subs.style.font} onChange={(e) => set({ style: { ...subs.style, font: e.target.value } })}>
                {status.subtitleFonts.map((f) => <option key={f} value={f}>{FONT_LABELS[f] ?? f}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="sub-color" className="mb-1 block text-[11px] font-semibold text-muted">Colour</label>
              <input id="sub-color" type="color" className="h-10 w-full cursor-pointer rounded-xl border border-line bg-surface p-1" value={subs.style.color} onChange={(e) => set({ style: { ...subs.style, color: e.target.value.toUpperCase() } })} />
            </div>
            <div>
              <label htmlFor="sub-bg" className="mb-1 block text-[11px] font-semibold text-muted">Background</label>
              <Select id="sub-bg" value={subs.style.background} onChange={(e) => set({ style: { ...subs.style, background: e.target.value } })}>
                {status.subtitleBackgrounds.map((b) => <option key={b} value={b}>{BACKGROUND_LABELS[b] ?? b}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="sub-position" className="mb-1 block text-[11px] font-semibold text-muted">Position</label>
              <Select id="sub-position" value={subs.style.position} onChange={(e) => set({ style: { ...subs.style, position: e.target.value } })}>
                {status.subtitlePositions.map((p) => <option key={p} value={p}>{POSITION_LABELS[p] ?? p}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="sub-size" className="mb-1 block text-[11px] font-semibold text-muted">Size</label>
              <Select id="sub-size" value={subs.style.size} onChange={(e) => set({ style: { ...subs.style, size: e.target.value } })}>
                {status.subtitleSizes.map((s) => <option key={s} value={s}>{SIZE_LABELS[s] ?? s}</option>)}
              </Select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button size="sm" variant={dirty ? 'primary' : 'secondary'} loading={busy === 'save'} disabled={!dirty || problems.some(Boolean)} onClick={() => void save()}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />{dirty ? 'Save changes' : 'Saved'}
            </Button>
            <Button size="sm" variant="secondary" loading={busy === 'srt'} disabled={problems.some(Boolean)} onClick={() => void srt()}><Download className="h-3.5 w-3.5" aria-hidden="true" />Download SRT</Button>
            <span className="text-[11px] text-muted">Export uses the lines shown here, saved or not.</span>
          </div>
        </>
      )}
    </section>
  );
}
