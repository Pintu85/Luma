import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HardDrive, Search } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  fetchAdminLargeMedia,
  fetchAdminMediaOverview,
  fetchAdminMediaUserFiles,
  fetchAdminMediaUsers,
} from '@/services/adminApi';
import type { AdminLargeFile, AdminMediaFile, AdminMediaOverview, AdminMediaUserRow } from '@/services/adminApi';
import { formatBytes } from '@/services/mediaLibraryApi';
import { formatDateTime } from '@/lib/utils';

const SOURCE_NAMES: Record<string, string> = {
  upload: 'Uploaded',
  ai_generated: 'AI generated',
  creative_studio: 'Creative Studio',
  reel_export: 'Reel export',
};

/** Media Library storage across all users. File names and sizes only; admins never get links to the files. */
export function AdminMedia() {
  const [overview, setOverview] = useState<AdminMediaOverview | null>(null);
  const [users, setUsers] = useState<{ total: number; pageSize: number; items: AdminMediaUserRow[] } | null>(null);
  const [large, setLarge] = useState<AdminLargeFile[] | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<{ name: string; items: AdminMediaFile[] | null; total: number } | null>(null);

  useEffect(() => {
    fetchAdminMediaOverview().then(setOverview).catch((err) => setError(err instanceof Error ? err.message : 'Could not load storage.'));
    fetchAdminLargeMedia().then(setLarge).catch(() => setLarge([]));
  }, []);

  const loadUsers = useCallback(() => {
    fetchAdminMediaUsers(query, page).then(setUsers).catch((err) => setError(err instanceof Error ? err.message : 'Could not load users.'));
  }, [query, page]);
  useEffect(loadUsers, [loadUsers]);

  const openUser = async (row: { userId: string; fullName: string }) => {
    setDetail({ name: row.fullName, items: null, total: 0 });
    try {
      const result = await fetchAdminMediaUserFiles(row.userId);
      setDetail({ name: result.user.fullName, items: result.items, total: result.total });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the files.');
      setDetail(null);
    }
  };

  const pages = users ? Math.max(1, Math.ceil(users.total / users.pageSize)) : 1;
  const storage = overview?.storage;

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Media storage</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Media Library usage across the platform. File names and sizes only; files themselves are never opened from here.</p>
      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

      {!overview ? <p className="text-sm text-muted">Loading…</p> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card p-5"><div className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Total stored</div><div className="mt-2 text-3xl font-extrabold text-ink">{formatBytes(overview.totalBytes)}</div><div className="mt-1 text-xs text-muted">{overview.totalFiles} files</div></div>
            <div className="card p-5"><div className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Images</div><div className="mt-2 text-3xl font-extrabold text-ink">{formatBytes(overview.imageBytes)}</div></div>
            <div className="card p-5"><div className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Videos</div><div className="mt-2 text-3xl font-extrabold text-ink">{formatBytes(overview.videoBytes)}</div></div>
            <div className="card p-5"><div className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Users with media</div><div className="mt-2 text-3xl font-extrabold text-ink">{overview.usersWithMedia}</div><div className="mt-1 text-xs text-muted">{overview.largeFiles} files of {overview.limits.largeFileMb} MB or more</div></div>
          </div>

          <section className="card mt-6 p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><HardDrive className="h-4 w-4" aria-hidden="true" />Storage configuration</h2>
            <div className="mt-3 space-y-2 text-sm">
              <p className="flex items-start gap-2">
                {storage?.available ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-600" aria-hidden="true" />}
                <span>
                  Media Library: {storage?.mode === 'r2' ? 'private R2 bucket' : storage?.mode === 'local' ? 'local disk (Development only)' : 'not configured, uploads are refused'}
                  {storage?.privateBucketProblem && storage.mode !== 'r2' && <span className="block text-xs text-muted">{storage.privateBucketProblem}</span>}
                </span>
              </p>
              <p className="flex items-start gap-2">
                {storage?.publicBucketProblem ? <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-600" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" aria-hidden="true" />}
                <span>
                  Publishing bucket (public, used for Instagram and Facebook): {storage?.publicBucketProblem ? 'not configured' : 'configured'}
                  {storage?.publicBucketProblem && <span className="block text-xs text-muted">{storage.publicBucketProblem}</span>}
                </span>
              </p>
              <p className="text-xs text-muted">
                Limits: images {overview.limits.maxImageMb} MB, videos {overview.limits.maxVideoMb} MB per file; links expire after {overview.limits.signedUrlMinutes} minutes.
                Plan storage: {overview.plans.map((p) => `${p.name} ${p.storageLimitMb ? formatBytes(p.storageLimitMb * 1024 * 1024) : 'unlimited'}`).join(' · ')} (change in Billing).
              </p>
              {overview.bySource.length > 0 && (
                <p className="text-xs text-muted">By source: {overview.bySource.map((s) => `${SOURCE_NAMES[s.source] ?? s.source} ${formatBytes(s.bytes)} (${s.files})`).join(' · ')}</p>
              )}
            </div>
          </section>
        </>
      )}

      <section className="card mt-6 overflow-x-auto p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">Storage by user</h2>
          <form className="relative min-w-[240px]" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" aria-label="Search users" className="input w-full pl-9" />
          </form>
        </div>
        {!users ? <p className="text-sm text-muted">Loading…</p> : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">User</th><th className="pb-2 pr-3 text-right">Used</th><th className="pb-2 pr-3 text-right">Files</th><th className="pb-2 pr-3 text-right">Videos</th><th className="pb-2 pr-3">Last upload</th><th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {users.items.map((row) => (
                <tr key={row.userId} className="border-t border-line">
                  <td className="py-2.5 pr-3"><span className="font-semibold text-ink">{row.fullName}</span><span className="block text-xs text-muted">{row.email}</span></td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-ink">{formatBytes(row.usedBytes)}</td>
                  <td className="py-2.5 pr-3 text-right">{row.files}</td>
                  <td className="py-2.5 pr-3 text-right">{row.videos}</td>
                  <td className="py-2.5 pr-3 text-muted">{formatDateTime(row.lastUploadAtUtc)}</td>
                  <td className="py-2.5 text-right"><button type="button" className="text-xs font-bold text-brand-600 hover:underline" onClick={() => void openUser(row)}>Files</button></td>
                </tr>
              ))}
              {users.items.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted">{query ? 'No users match.' : 'No one has stored media yet.'}</td></tr>}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-muted">Page {page} of {pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </section>

      <section className="card mt-6 overflow-x-auto p-5">
        <h2 className="mb-3 text-sm font-bold text-ink">Largest files {overview && <span className="font-normal text-muted">({overview.limits.largeFileMb} MB or more)</span>}</h2>
        {!large ? <p className="text-sm text-muted">Loading…</p> : large.length === 0 ? <p className="text-sm text-muted">No unusually large files.</p> : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">File</th><th className="pb-2 pr-3">User</th><th className="pb-2 pr-3 text-right">Size</th><th className="pb-2 pr-3">Source</th><th className="pb-2">Added</th>
              </tr>
            </thead>
            <tbody>
              {large.map((f) => (
                <tr key={f.id} className="border-t border-line">
                  <td className="py-2 pr-3 text-ink">{f.fileName}<span className="block text-xs text-muted">{f.contentType}</span></td>
                  <td className="py-2 pr-3"><button type="button" className="text-left hover:underline" onClick={() => void openUser(f)}>{f.fullName}<span className="block text-xs text-muted">{f.email}</span></button></td>
                  <td className="py-2 pr-3 text-right font-semibold text-ink">{formatBytes(f.sizeBytes)}</td>
                  <td className="py-2 pr-3 text-muted">{SOURCE_NAMES[f.source] ?? f.source}</td>
                  <td className="py-2 text-muted">{formatDateTime(f.createdAtUtc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {detail && (
        <Modal open onClose={() => setDetail(null)} size="lg" title={`Files of ${detail.name}`} description={detail.items ? `${detail.total} files, largest first` : undefined}>
          {!detail.items ? <p className="text-sm text-muted">Loading…</p> : (
            <ul className="divide-y divide-line text-sm">
              {detail.items.map((f) => (
                <li key={f.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="text-ink">{f.fileName}<span className="ml-2 text-xs text-muted">{SOURCE_NAMES[f.source] ?? f.source}</span></span>
                  <span className="text-xs text-muted">{formatBytes(f.sizeBytes)} · {formatDateTime(f.createdAtUtc)}</span>
                </li>
              ))}
              {detail.items.length === 0 && <li className="py-4 text-center text-muted">No files.</li>}
            </ul>
          )}
        </Modal>
      )}
    </div>
  );
}
