import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Download, Minus, Palette, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAppStore } from '@/store/useAppStore';
import {
  KIND_LABELS,
  SOURCE_LABELS,
  deleteMedia,
  downloadMedia,
  formatBytes,
  getMedia,
  getMediaLink,
  updateMedia,
} from '@/services/mediaLibraryApi';
import type { MediaAsset, MediaAssetDetail } from '@/services/mediaLibraryApi';
import { formatDateTime } from '@/lib/utils';

interface Props {
  assetId: string;
  onClose: () => void;
  onChanged: (asset: MediaAsset) => void;
  onDeleted: (id: string) => void;
}

export function MediaPreview({ assetId, onClose, onChanged, onDeleted }: Props) {
  const toast = useAppStore((state) => state.toast);
  const navigate = useNavigate();
  const [detail, setDetail] = useState<MediaAssetDetail | null>(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [name, setName] = useState('');
  const [tags, setTags] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null);

  useEffect(() => {
    let alive = true;
    getMedia(assetId)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        setName(d.asset.fileName);
        setTags(d.asset.tags.join(', '));
        setDescription(d.asset.description);
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'This file could not be loaded.'));
    return () => { alive = false; };
  }, [assetId]);

  const asset = detail?.asset;
  const dirty = asset && (name.trim() !== asset.fileName || tags !== asset.tags.join(', ') || description !== asset.description);

  const save = async () => {
    if (!asset || saving) return;
    if (!name.trim()) { toast('Enter a file name.', 'error'); return; }
    setSaving(true);
    try {
      const updated = await updateMedia(asset.id, {
        fileName: name.trim(),
        description,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      setDetail((d) => (d ? { ...d, asset: { ...updated, previewUrl: d.asset.previewUrl, previewExpiresAtUtc: d.asset.previewExpiresAtUtc } } : d));
      setName(updated.fileName);
      setTags(updated.tags.join(', '));
      onChanged(updated);
      toast('Saved.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save the changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!asset) return;
    setDeleting(true);
    try {
      await deleteMedia(asset.id);
      toast('File deleted.', 'success');
      onDeleted(asset.id);
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete the file.', 'error');
      setConfirming(false);
    } finally {
      setDeleting(false);
    }
  };

  const download = async () => {
    if (!asset) return;
    setBusy('download');
    try { await downloadMedia(asset); } catch (err) { toast(err instanceof Error ? err.message : 'Could not start the download.', 'error'); }
    finally { setBusy(null); }
  };

  const copyLink = async () => {
    if (!asset) return;
    setBusy('copy');
    try {
      const { url } = await getMediaLink(asset.id);
      await navigator.clipboard.writeText(url);
      toast('Link copied. It stops working after a few minutes.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not copy the link.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const designUses = detail?.usages.filter((u) => u.kind === 'design') ?? [];

  return (
    <>
      <Modal open onClose={onClose} size="full" title={asset?.fileName ?? 'File'} description={asset ? `${KIND_LABELS[asset.kind]} · ${formatBytes(asset.sizeBytes)}` : undefined}>
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        {!detail && !error && <p className="text-sm text-muted">Loading…</p>}
        {asset && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div>
              <div className="relative flex h-[min(60vh,560px)] items-center justify-center overflow-auto rounded-2xl bg-surface2">
                {!asset.previewUrl ? (
                  <p className="text-sm text-muted">Preview unavailable.</p>
                ) : asset.mediaType === 'video' ? (
                  <video src={asset.previewUrl} controls playsInline className="max-h-full max-w-full" />
                ) : asset.mediaType === 'audio' ? (
                  <audio src={asset.previewUrl} controls className="w-full max-w-md" />
                ) : (
                  <img src={asset.previewUrl} alt={asset.fileName} style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }} className="max-h-full max-w-full object-contain transition-transform" />
                )}
              </div>
              {asset.mediaType === 'image' && (
                <div className="mt-2 flex items-center justify-center gap-1" role="group" aria-label="Zoom">
                  <Button size="icon" variant="ghost" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><Minus className="h-4 w-4" /></Button>
                  <span className="w-14 text-center text-xs font-semibold text-muted">{Math.round(zoom * 100)}%</span>
                  <Button size="icon" variant="ghost" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}><Plus className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Reset zoom" onClick={() => setZoom(1)}><RotateCcw className="h-4 w-4" /></Button>
                </div>
              )}
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <label htmlFor="media-name" className="mb-1 block text-xs font-semibold text-muted">File name</label>
                <input id="media-name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className="input w-full" />
              </div>
              <div>
                <label htmlFor="media-tags" className="mb-1 block text-xs font-semibold text-muted">Tags (comma separated)</label>
                <input id="media-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="launch, summer" className="input w-full" />
              </div>
              <div>
                <label htmlFor="media-desc" className="mb-1 block text-xs font-semibold text-muted">Description</label>
                <textarea id="media-desc" value={description} maxLength={1000} rows={2} onChange={(e) => setDescription(e.target.value)} className="input w-full resize-y" />
              </div>
              {dirty && <Button size="sm" onClick={() => void save()} loading={saving}>Save changes</Button>}

              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-line p-3 text-xs">
                <dt className="text-muted">Type</dt><dd className="text-ink">{KIND_LABELS[asset.kind]} ({asset.fileExtension.replace('.', '').toUpperCase()})</dd>
                <dt className="text-muted">Size</dt><dd className="text-ink">{formatBytes(asset.sizeBytes)}</dd>
                {asset.durationSeconds ? (<><dt className="text-muted">Length</dt><dd className="text-ink">{asset.durationSeconds.toFixed(1)} s</dd></>) : null}
                <dt className="text-muted">Added</dt><dd className="text-ink">{formatDateTime(asset.createdAtUtc)}</dd>
                <dt className="text-muted">Source</dt><dd className="text-ink">{SOURCE_LABELS[asset.source]}</dd>
                <dt className="text-muted">Business</dt><dd className="text-ink">{asset.businessName ?? 'None'}</dd>
                <dt className="text-muted">Original name</dt><dd className="break-all text-ink">{asset.originalFileName}</dd>
                {asset.prompt && (<><dt className="text-muted">How it was made</dt><dd className="text-ink">{asset.prompt}</dd></>)}
              </dl>

              {detail.usages.length > 0 && (
                <div>
                  <h3 className="mb-1 text-xs font-semibold text-muted">Used in</h3>
                  <ul className="space-y-1 text-xs">
                    {detail.usages.map((u) => (
                      <li key={`${u.kind}-${u.refId}`} className="text-ink">{u.kind === 'design' ? 'Design' : 'Exported Reel'}: {u.refName}</li>
                    ))}
                  </ul>
                  {designUses.length > 0 && <p className="mt-1 text-xs text-muted">Delete those designs first to delete this file.</p>}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void download()} loading={busy === 'download'}><Download className="h-4 w-4" />Download</Button>
                <Button size="sm" variant="ghost" onClick={() => void copyLink()} loading={busy === 'copy'}><Copy className="h-4 w-4" />Copy link</Button>
                {asset.hasDesign && (
                  <Button size="sm" variant="secondary" onClick={() => { onClose(); navigate(`/creatives?design=${asset.id}`); }}><Palette className="h-4 w-4" />Edit in Creative Studio</Button>
                )}
                <Button size="sm" variant="danger" onClick={() => setConfirming(true)} disabled={designUses.length > 0}><Trash2 className="h-4 w-4" />Delete</Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void remove()}
        loading={deleting}
        title="Delete this file?"
        description="It is removed from your Media Library and storage. Posts already published keep their own copy. This cannot be undone."
        confirmLabel="Delete file"
      />
    </>
  );
}
