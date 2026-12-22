import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { MediaThumb } from '@/components/media/MediaThumb';
import { useAppStore } from '@/store/useAppStore';
import { KIND_LABELS, formatBytes, getMediaStatus, listMedia, uploadMedia } from '@/services/mediaLibraryApi';
import type { MediaAsset, MediaKind, MediaStatus } from '@/services/mediaLibraryApi';
import { precheck } from '@/components/media/useUploadQueue';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (asset: MediaAsset) => void;
  /** Which kinds can be picked, for example ['image', 'design'] for a photo. */
  kinds: MediaKind[];
  title?: string;
  businessId?: string | null;
}

const PAGE_SIZE = 24;

/** Choose a file from the Media Library (or upload a new one and choose it). */
export function MediaPicker({ open, onClose, onPick, kinds, title = 'Choose from Media Library', businessId }: Props) {
  const toast = useAppStore((state) => state.toast);
  const [status, setStatus] = useState<MediaStatus | null>(null);
  const [kind, setKind] = useState<MediaKind>(kinds[0]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const kindsKey = kinds.join(',');

  useEffect(() => {
    if (!open) return;
    setKind(kindsKey.split(',')[0] as MediaKind);
    getMediaStatus().then(setStatus).catch(() => setStatus(null));
  }, [open, kindsKey]);

  const load = useCallback(async (nextPage: number) => {
    setLoading(true);
    try {
      const result = await listMedia({ kind, search: query, page: nextPage, pageSize: PAGE_SIZE });
      setItems((list) => (nextPage === 1 ? result.items : [...list, ...result.items]));
      setTotal(result.total);
      setPage(nextPage);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your Media Library could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [kind, query]);

  useEffect(() => {
    if (open) void load(1);
  }, [open, load]);

  const upload = async (file: File) => {
    const problem = precheck(file, status);
    if (problem) { toast(problem, 'error'); return; }
    const isVideo = file.type.startsWith('video/');
    if (!kinds.includes(isVideo ? 'video' : 'image')) {
      toast(`Choose ${kinds.includes('video') ? 'a video' : 'an image'} here.`, 'error');
      return;
    }
    setUploading(0);
    try {
      const result = await uploadMedia(file, file.name, { businessId, onProgress: setUploading });
      onPick(result.asset);
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'The upload failed.', 'error');
    } finally {
      setUploading(null);
    }
  };

  const accept = kinds.includes('video') && !kinds.includes('image')
    ? 'video/mp4,video/quicktime,video/webm'
    : kinds.includes('video') ? 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm' : 'image/jpeg,image/png,image/webp';

  return (
    <Modal open={open} onClose={onClose} size="xl" title={title}>
      {status && !status.available ? (
        <p className="text-sm text-muted">Media storage is not set up on the server yet, so the Media Library is unavailable. Ask an admin to configure it.</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <form className="relative min-w-[200px] flex-1" onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); }}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or tag" aria-label="Search media" className="input w-full pl-9" />
            </form>
            {kinds.length > 1 && (
              <div className="flex gap-1" role="group" aria-label="Media type">
                {kinds.map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
                    className={cn('rounded-lg px-3 py-1.5 text-xs font-bold transition', kind === k ? 'bg-brand-500 text-white' : 'text-muted hover:bg-surface2 hover:text-ink')}>
                    {KIND_LABELS[k]}s
                  </button>
                ))}
              </div>
            )}
            <input ref={fileInput} type="file" accept={accept} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
            <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()} loading={uploading !== null}>
              <Upload className="h-4 w-4" />{uploading !== null ? `${Math.round(uploading * 100)}%` : 'Upload new'}
            </Button>
          </div>

          {error && <p role="alert" className="mb-3 text-sm text-rose-600">{error}</p>}
          {!loading && items.length === 0 && !error && (
            <p className="py-10 text-center text-sm text-muted">
              No {KIND_LABELS[kind].toLowerCase()}s{query ? ' match your search' : ' yet'}. Upload one, or manage files in the <Link to="/media" className="font-semibold text-brand-600 hover:underline" onClick={onClose}>Media Library</Link>.
            </p>
          )}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items.map((asset) => (
              <li key={asset.id}>
                <button type="button" onClick={() => { onPick(asset); onClose(); }}
                  className="group block w-full overflow-hidden rounded-xl border border-line text-left transition hover:border-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                  <MediaThumb asset={asset} className="aspect-square" onExpired={() => void load(1)} />
                  <span className="block truncate px-2 pt-1.5 text-xs font-semibold text-ink">{asset.fileName}</span>
                  <span className="block px-2 pb-1.5 text-[11px] text-muted">{formatBytes(asset.sizeBytes)}</span>
                </button>
              </li>
            ))}
          </ul>
          {loading && <p className="mt-3 text-center text-sm text-muted">Loading…</p>}
          {!loading && items.length < total && (
            <div className="mt-4 text-center"><Button size="sm" variant="ghost" onClick={() => void load(page + 1)}>Load more</Button></div>
          )}
        </>
      )}
    </Modal>
  );
}
