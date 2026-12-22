import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { Download, Grid2x2, HardDrive, Images, List, RotateCcw, Search, Upload, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaThumb } from '@/components/media/MediaThumb';
import { MediaPreview } from '@/components/media/MediaPreview';
import { useUploadQueue } from '@/components/media/useUploadQueue';
import { useAppStore } from '@/store/useAppStore';
import {
  ACCEPTED_MEDIA,
  KIND_LABELS,
  SOURCE_LABELS,
  downloadMedia,
  formatBytes,
  getMediaStatus,
  getStorageUsage,
  listMedia,
} from '@/services/mediaLibraryApi';
import type { MediaAsset, MediaKind, MediaPage, MediaSort, MediaSource, MediaStatus, StorageUsage } from '@/services/mediaLibraryApi';
import { cn, formatDateShort } from '@/lib/utils';

const PAGE_SIZE = 24;
const VIEW_KEY = 'luma:media-view';
/** Preview links last 15 minutes; refresh the list a little before that. */
const REFRESH_MS = 12 * 60 * 1000;

function dayStartIso(date: string, addDays = 0): string | undefined {
  if (!date) return undefined;
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + addDays);
  return d.toISOString();
}

function StorageCard({ usage }: { usage: StorageUsage | null }) {
  if (!usage) return <div className="card h-[108px] animate-pulse p-5" aria-hidden="true" />;
  const percent = usage.limitBytes ? Math.min(100, (usage.usedBytes / usage.limitBytes) * 100) : null;
  return (
    <section className="card p-5" aria-label="Storage usage">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><HardDrive className="h-4 w-4 text-brand-600" aria-hidden="true" />Storage</h2>
        <p className="text-sm text-muted">
          <span className="font-bold text-ink">{formatBytes(usage.usedBytes)}</span>
          {usage.limitBytes ? ` of ${formatBytes(usage.limitBytes)} on the ${usage.planName} plan` : ` used · no limit on the ${usage.planName} plan`}
        </p>
      </div>
      {percent !== null && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used">
          <div className={cn('h-full rounded-full', percent > 90 ? 'bg-rose-500' : percent > 70 ? 'bg-amber-500' : 'bg-brand-500')} style={{ width: `${Math.max(percent, 1)}%` }} />
        </div>
      )}
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
        <div><dt className="inline">Images: </dt><dd className="inline font-semibold text-ink">{formatBytes(usage.imageBytes)} ({usage.imageCount})</dd></div>
        <div><dt className="inline">Videos: </dt><dd className="inline font-semibold text-ink">{formatBytes(usage.videoBytes)} ({usage.videoCount})</dd></div>
        <div><dt className="inline">Files: </dt><dd className="inline font-semibold text-ink">{usage.fileCount}</dd></div>
      </dl>
    </section>
  );
}

export function MediaLibrary() {
  const businesses = useAppStore((s) => s.businesses);
  const activeBusinessId = useAppStore((s) => s.activeBusinessId);
  const authMode = useAppStore((s) => s.authMode);
  const toast = useAppStore((s) => s.toast);
  const apiMode = authMode === 'api';

  const [status, setStatus] = useState<MediaStatus | null>(null);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [data, setData] = useState<MediaPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<MediaKind | ''>('');
  const [source, setSource] = useState<MediaSource | ''>('');
  const [businessFilter, setBusinessFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<MediaSort>('newest');
  const [page, setPage] = useState(1);
  const [view, setView] = useState<'grid' | 'list'>(() => (window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'));
  const [uploadBusiness, setUploadBusiness] = useState<string>(activeBusinessId || '');
  const [uploadBusinessChosen, setUploadBusinessChosen] = useState(false);
  // Businesses load after the page; follow the active business until the user picks one.
  useEffect(() => {
    if (!uploadBusinessChosen) setUploadBusiness(activeBusinessId || '');
  }, [activeBusinessId, uploadBusinessChosen]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const filtered = Boolean(query || kind || source || businessFilter || from || to);

  const load = useCallback(async (silent = false) => {
    if (!apiMode) return;
    if (!silent) setLoading(true);
    try {
      const result = await listMedia({
        search: query, kind, source, businessId: businessFilter, sort, page, pageSize: PAGE_SIZE,
        from: dayStartIso(from), to: dayStartIso(to, 1),
      });
      setData(result);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your Media Library could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [apiMode, query, kind, source, businessFilter, sort, page, from, to]);

  const loadUsage = useCallback(() => {
    if (apiMode) getStorageUsage().then(setUsage).catch(() => undefined);
  }, [apiMode]);

  useEffect(() => {
    if (!apiMode) return;
    getMediaStatus().then(setStatus).catch((err) => setError(err instanceof Error ? err.message : 'The Media Library is unavailable.'));
    loadUsage();
  }, [apiMode, loadUsage]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(true), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const queue = useUploadQueue({
    businessId: uploadBusiness || null,
    status,
    onUploaded: () => { void load(true); loadUsage(); },
  });
  const activeUploads = queue.items.filter((i) => i.state === 'queued' || i.state === 'uploading').length;

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const resetFilters = () => {
    setSearch(''); setQuery(''); setKind(''); setSource(''); setBusinessFilter(''); setFrom(''); setTo(''); setPage(1);
  };
  const setFilter = <T,>(setter: (v: T) => void) => (value: T) => { setter(value); setPage(1); };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) queue.add(event.dataTransfer.files);
  };

  const replaceItem = (asset: MediaAsset) =>
    setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === asset.id ? { ...i, ...asset, previewUrl: i.previewUrl, previewExpiresAtUtc: i.previewExpiresAtUtc } : i)) } : d));

  const download = async (asset: MediaAsset) => {
    try { await downloadMedia(asset); } catch (err) { toast(err instanceof Error ? err.message : 'Could not start the download.', 'error'); }
  };

  const businessOptions = useMemo(() => businesses.map((b) => ({ id: b.id, name: b.name })), [businesses]);

  if (!apiMode) {
    return (
      <div>
        <PageHeader title="Media Library" icon={Images} description="All your images, videos, designs and Reels in one place." />
        <EmptyState icon={Images} title="Sign in to the Luma server" description="The Media Library keeps files on the Luma server, so it needs an account signed in with the API." />
      </div>
    );
  }

  const storageOff = status !== null && !status.available;

  return (
    <div
      onDragOver={(e) => { if (!storageOff && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={storageOff ? undefined : onDrop}
      className="relative"
    >
      <PageHeader
        title="Media Library"
        icon={Images}
        description="All your images, videos, Creative Studio designs and exported Reels in one place."
        actions={!storageOff && (
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Business for new uploads" value={uploadBusiness} onChange={(e) => { setUploadBusiness(e.target.value); setUploadBusinessChosen(true); }} className="min-w-[160px]">
              <option value="">No business</option>
              {businessOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <input ref={fileInput} type="file" multiple accept={ACCEPTED_MEDIA} className="hidden" onChange={(e) => { if (e.target.files?.length) queue.add(e.target.files); e.target.value = ''; }} />
            <Button onClick={() => fileInput.current?.click()}><Upload className="h-4 w-4" />Upload</Button>
          </div>
        )}
      />

      {storageOff ? (
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Media storage is not set up</h2>
          <p className="mt-1 text-sm text-muted">The server has no private storage bucket configured, so files cannot be saved yet. Ask an admin to set up Cloudflare R2 for the Media Library.</p>
        </section>
      ) : (
        <div className="space-y-5">
          <StorageCard usage={usage} />

          {queue.items.length > 0 && (
            <section className="card p-4" aria-label="Uploads">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink">Uploads {activeUploads > 0 && <span className="font-normal text-muted">({activeUploads} in progress)</span>}</h2>
                <Button size="sm" variant="ghost" onClick={queue.clearFinished}>Clear finished</Button>
              </div>
              <ul className="divide-y divide-line">
                {queue.items.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{item.file.name} <span className="font-normal text-muted">· {formatBytes(item.file.size)}</span></p>
                      {item.state === 'uploading' && (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={Math.round(item.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${item.file.name}`}>
                          <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                        </div>
                      )}
                      <p className={cn('mt-0.5 text-xs', item.state === 'error' ? 'text-rose-600' : 'text-muted')} role={item.state === 'error' ? 'alert' : undefined}>
                        {item.state === 'queued' && 'Waiting…'}
                        {item.state === 'uploading' && `${Math.round(item.progress * 100)}%`}
                        {item.state === 'done' && (item.duplicate ? 'Already in your library' : 'Uploaded')}
                        {item.state === 'cancelled' && 'Cancelled'}
                        {item.state === 'error' && item.error}
                      </p>
                    </div>
                    {(item.state === 'queued' || item.state === 'uploading') && (
                      <Button size="sm" variant="ghost" onClick={() => queue.cancel(item.key)} aria-label={`Cancel ${item.file.name}`}><X className="h-4 w-4" />Cancel</Button>
                    )}
                    {(item.state === 'error' || item.state === 'cancelled') && (
                      <Button size="sm" variant="ghost" onClick={() => queue.retry(item.key)} aria-label={`Retry ${item.file.name}`}><RotateCcw className="h-4 w-4" />Retry</Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card p-4" aria-label="Filters">
            <div className="flex flex-wrap items-center gap-2">
              <form className="relative min-w-[220px] flex-1" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, tag or description" aria-label="Search media" className="input w-full pl-9" />
              </form>
              <Select aria-label="Type" value={kind} onChange={(e) => setFilter(setKind)(e.target.value as MediaKind | '')}>
                <option value="">All types</option>
                {(Object.keys(KIND_LABELS) as MediaKind[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}s</option>)}
              </Select>
              <Select aria-label="Source" value={source} onChange={(e) => setFilter(setSource)(e.target.value as MediaSource | '')}>
                <option value="">All sources</option>
                {(Object.keys(SOURCE_LABELS) as MediaSource[]).map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
              </Select>
              <Select aria-label="Business" value={businessFilter} onChange={(e) => setFilter(setBusinessFilter)(e.target.value)}>
                <option value="">All businesses</option>
                <option value="none">No business</option>
                {businessOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Select aria-label="Sort" value={sort} onChange={(e) => setFilter(setSort)(e.target.value as MediaSort)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="largest">Largest first</option>
                <option value="smallest">Smallest first</option>
                <option value="name">Name</option>
              </Select>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <label className="flex items-center gap-1.5">From <input type="date" value={from} max={to || undefined} onChange={(e) => setFilter(setFrom)(e.target.value)} className="input py-1 text-xs" /></label>
              <label className="flex items-center gap-1.5">To <input type="date" value={to} min={from || undefined} onChange={(e) => setFilter(setTo)(e.target.value)} className="input py-1 text-xs" /></label>
              {filtered && <Button size="sm" variant="ghost" onClick={resetFilters}>Clear filters</Button>}
              <div className="ml-auto flex gap-1" role="group" aria-label="View">
                <Button size="icon" variant={view === 'grid' ? 'secondary' : 'ghost'} aria-pressed={view === 'grid'} aria-label="Grid view" onClick={() => { setView('grid'); window.localStorage.setItem(VIEW_KEY, 'grid'); }}><Grid2x2 className="h-4 w-4" /></Button>
                <Button size="icon" variant={view === 'list' ? 'secondary' : 'ghost'} aria-pressed={view === 'list'} aria-label="List view" onClick={() => { setView('list'); window.localStorage.setItem(VIEW_KEY, 'list'); }}><List className="h-4 w-4" /></Button>
              </div>
            </div>
          </section>

          {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

          {!data && loading && <p className="text-sm text-muted">Loading your files…</p>}

          {data && data.items.length === 0 && (
            filtered ? (
              <EmptyState icon={Search} title="No files match" description="Try another search or clear the filters." action={<Button variant="secondary" onClick={resetFilters}>Clear filters</Button>} />
            ) : (
              <EmptyState icon={Images} title="Your Media Library is empty" description="Upload images and videos, or save designs from Creative Studio and Reels from the Reel creator. You can also drop files anywhere on this page." action={<Button onClick={() => fileInput.current?.click()}><Upload className="h-4 w-4" />Upload files</Button>} />
            )
          )}

          {data && data.items.length > 0 && view === 'grid' && (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" aria-busy={loading}>
              {data.items.map((asset) => (
                <li key={asset.id} className="card group overflow-hidden p-0">
                  <button type="button" onClick={() => setPreviewId(asset.id)} className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" aria-label={`Open ${asset.fileName}`}>
                    <MediaThumb asset={asset} className="aspect-square" onExpired={() => void load(true)} />
                  </button>
                  <div className="p-2.5">
                    <p className="truncate text-sm font-semibold text-ink" title={asset.fileName}>{asset.fileName}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{KIND_LABELS[asset.kind]} · {formatBytes(asset.sizeBytes)} · {formatDateShort(asset.createdAtUtc)}</p>
                    <p className="truncate text-[11px] text-muted">{SOURCE_LABELS[asset.source]}{asset.businessName ? ` · ${asset.businessName}` : ''}</p>
                    {asset.tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {asset.tags.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-surface2 px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t}</span>)}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {data && data.items.length > 0 && view === 'list' && (
            <section className="card overflow-x-auto p-0">
              <table className="w-full min-w-[760px] text-left text-sm" aria-busy={loading}>
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                    <th className="px-4 py-3">File</th><th className="py-3 pr-3">Type</th><th className="py-3 pr-3">Size</th><th className="py-3 pr-3">Added</th>
                    <th className="py-3 pr-3">Source</th><th className="py-3 pr-3">Business</th><th className="py-3 pr-4" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((asset) => (
                    <tr key={asset.id} className="border-t border-line">
                      <td className="px-4 py-2">
                        <button type="button" onClick={() => setPreviewId(asset.id)} className="flex items-center gap-3 text-left">
                          <MediaThumb asset={asset} className="h-10 w-10 shrink-0 rounded-lg" onExpired={() => void load(true)} />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-ink hover:underline">{asset.fileName}</span>
                            {asset.tags.length > 0 && <span className="block truncate text-[11px] text-muted">{asset.tags.join(', ')}</span>}
                          </span>
                        </button>
                      </td>
                      <td className="py-2 pr-3 text-muted">{KIND_LABELS[asset.kind]}</td>
                      <td className="py-2 pr-3 text-muted">{formatBytes(asset.sizeBytes)}</td>
                      <td className="py-2 pr-3 text-muted">{formatDateShort(asset.createdAtUtc)}</td>
                      <td className="py-2 pr-3 text-muted">{SOURCE_LABELS[asset.source]}</td>
                      <td className="py-2 pr-3 text-muted">{asset.businessName ?? '—'}</td>
                      <td className="py-2 pr-4 text-right">
                        <Button size="icon" variant="ghost" aria-label={`Download ${asset.fileName}`} onClick={() => void download(asset)}><Download className="h-4 w-4" /></Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {data && pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-muted">Page {page} of {pages} · {data.total} files</span>
              <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-brand-500/10 backdrop-blur-sm">
          <p className="rounded-2xl bg-surface px-6 py-4 text-sm font-bold text-ink shadow-xl">Drop files to upload</p>
        </div>
      )}

      {previewId && (
        <MediaPreview
          assetId={previewId}
          onClose={() => setPreviewId(null)}
          onChanged={replaceItem}
          onDeleted={() => { void load(true); loadUsage(); }}
        />
      )}
    </div>
  );
}
