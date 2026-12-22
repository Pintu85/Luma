import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Music, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { deleteMusicTrack, fetchMusicTracks, updateMusicTrack, uploadMusicTrack } from '@/services/adminApi';
import type { MusicLibraryAdmin, MusicTrackAdmin, NewMusicTrackInput } from '@/services/adminApi';
import { formatBytes } from '@/services/mediaLibraryApi';
import { formatDateTime } from '@/lib/utils';

const EMPTY: NewMusicTrackInput = { title: '', artist: '', mood: '', licenseName: '', licenseUrl: '', sourceUrl: '', attribution: '', allowsCommercialUse: false };
const MOODS = ['upbeat', 'calm', 'cinematic', 'corporate', 'happy', 'emotional', 'energetic', 'lofi'];

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

/**
 * The licensed background music every user can pick in Reel Studio. Each track needs its licence; only active
 * tracks confirmed for commercial and social media use are offered to users.
 */
export function AdminMusic() {
  const [library, setLibrary] = useState<MusicLibraryAdmin | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState<NewMusicTrackInput>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<MusicTrackAdmin | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    fetchMusicTracks().then(setLibrary).catch((err) => setError(errorText(err, 'Could not load the music library.')));
  }, []);
  useEffect(load, [load]);

  const set = <K extends keyof NewMusicTrackInput>(key: K, value: NewMusicTrackInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const canSave = Boolean(file && form.title.trim() && form.licenseName.trim() && form.allowsCommercialUse);

  const save = async () => {
    if (!file || !canSave) return;
    setSaving(true);
    setError('');
    try {
      await uploadMusicTrack(file, form);
      setForm(EMPTY);
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      load();
    } catch (err) {
      setError(errorText(err, 'The track could not be added.'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (track: MusicTrackAdmin) => {
    setBusyId(track.id);
    try {
      await updateMusicTrack(track.id, { isActive: !track.isActive });
      load();
    } catch (err) {
      setError(errorText(err, 'The track could not be changed.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    const track = toDelete;
    setToDelete(null);
    setBusyId(track.id);
    try {
      await deleteMusicTrack(track.id);
      load();
    } catch (err) {
      setError(errorText(err, 'The track could not be deleted.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Music library</h1>
      <p className="mb-6 mt-1 max-w-3xl text-sm text-muted">
        Background music users can add to Reels. Only add tracks you have the right to share for commercial and social media use, such as tracks you bought
        a licence for or royalty-free tracks whose licence allows it. Never add music downloaded from YouTube or other sources without a licence.
      </p>
      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}
      {library && !library.storageAvailable && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />Media storage is not configured, so tracks cannot be stored. Set up the private R2 bucket first.
        </div>
      )}

      <section className="card p-5" aria-label="Add a track">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Upload className="h-4 w-4" aria-hidden="true" />Add a licensed track</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="music-file" className="label">Audio file (MP3, WAV, M4A, AAC, OGG or FLAC, up to {library?.maxMb ?? 25} MB)</label>
            <input id="music-file" ref={fileInput} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <div>
            <label htmlFor="music-title" className="label">Title *</label>
            <input id="music-title" className="input" maxLength={120} value={form.title} onChange={(e) => set('title', e.target.value)} />
          </div>
          <div>
            <label htmlFor="music-artist" className="label">Artist</label>
            <input id="music-artist" className="input" maxLength={120} value={form.artist} onChange={(e) => set('artist', e.target.value)} />
          </div>
          <div>
            <label htmlFor="music-mood" className="label">Mood</label>
            <input id="music-mood" className="input" maxLength={40} list="music-moods" value={form.mood} onChange={(e) => set('mood', e.target.value)} />
            <datalist id="music-moods">{MOODS.map((m) => <option key={m} value={m} />)}</datalist>
          </div>
          <div>
            <label htmlFor="music-license" className="label">Licence *</label>
            <input id="music-license" className="input" maxLength={120} placeholder="For example: Pixabay Content License" value={form.licenseName} onChange={(e) => set('licenseName', e.target.value)} />
          </div>
          <div>
            <label htmlFor="music-license-url" className="label">Licence link</label>
            <input id="music-license-url" className="input" type="url" placeholder="https://" value={form.licenseUrl} onChange={(e) => set('licenseUrl', e.target.value)} />
          </div>
          <div>
            <label htmlFor="music-source-url" className="label">Where the track came from</label>
            <input id="music-source-url" className="input" type="url" placeholder="https://" value={form.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="music-attribution" className="label">Credit line (when the licence asks for one)</label>
            <input id="music-attribution" className="input" maxLength={300} placeholder="For example: Music by Jane Doe (CC BY 4.0)" value={form.attribution} onChange={(e) => set('attribution', e.target.value)} />
            <p className="help">Users see this line next to the track and after exporting a Reel that uses it.</p>
          </div>
          <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
            <input type="checkbox" className="mt-1" checked={form.allowsCommercialUse} onChange={(e) => set('allowsCommercialUse', e.target.checked)} />
            <span>I confirm this licence allows commercial use in social media videos made by our users. *</span>
          </label>
        </div>
        <div className="mt-4"><Button onClick={() => void save()} loading={saving} disabled={!canSave}>Add track</Button></div>
      </section>

      <section className="card mt-6 p-5" aria-label="Tracks">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><Music className="h-4 w-4" aria-hidden="true" />Tracks</h2>
        {!library ? <p className="mt-3 text-sm text-muted">Loading…</p> : library.tracks.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No tracks yet. Users can still upload their own audio.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr><th className="py-2 pr-3">Track</th><th className="py-2 pr-3">Licence</th><th className="py-2 pr-3">Length</th><th className="py-2 pr-3">Added</th><th className="py-2 pr-3">Status</th><th className="py-2" /></tr>
              </thead>
              <tbody>
                {library.tracks.map((t) => (
                  <tr key={t.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3">
                      <div className="font-semibold text-ink">{t.title}</div>
                      <div className="text-xs text-muted">{[t.artist, t.mood, formatBytes(t.sizeBytes)].filter(Boolean).join(' · ')}</div>
                      {t.attribution && <div className="text-xs text-muted">Credit: {t.attribution}</div>}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="text-ink">{t.licenseName}</div>
                      <div className="flex gap-2 text-xs">
                        {t.licenseUrl && <a href={t.licenseUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-brand-600 hover:underline">Licence<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
                        {t.sourceUrl && <a href={t.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-brand-600 hover:underline">Source<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
                      </div>
                      {!t.allowsCommercialUse && <div className="text-xs font-semibold text-amber-700">Not confirmed for commercial use: hidden from users</div>}
                    </td>
                    <td className="py-2 pr-3 text-muted">{t.durationSeconds ? `${t.durationSeconds.toFixed(0)} s` : '—'}</td>
                    <td className="py-2 pr-3 text-muted">{formatDateTime(t.createdAtUtc)}</td>
                    <td className="py-2 pr-3">
                      <Button size="sm" variant="secondary" loading={busyId === t.id} onClick={() => void toggle(t)}>{t.isActive ? 'Active · hide' : 'Hidden · show'}</Button>
                    </td>
                    <td className="py-2">
                      <Button size="icon" variant="ghost" aria-label={`Delete ${t.title}`} onClick={() => setToDelete(t)} disabled={busyId === t.id}><Trash2 className="h-4 w-4" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this track?"
        description={`"${toDelete?.title ?? ''}" and its file will be removed. Reels already exported keep their sound; drafts that picked it will need another track.`}
        confirmLabel="Delete track"
        tone="danger"
        onConfirm={() => void remove()}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
