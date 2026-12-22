import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { AdminData } from './AdminLayout';
import { cn, formatDateTime } from '@/lib/utils';

export function AdminUsage() {
  const { usage, loading } = useOutletContext<AdminData>();
  const [filter, setFilter] = useState<'all' | 'failed'>('all');
  const list = useMemo(() => (filter === 'failed' ? usage.filter((u) => u.status.toLowerCase() !== 'success') : usage), [usage, filter]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-ink">AI requests</h2>
          <p className="mt-1 text-sm text-muted">The latest {usage.length} AI requests across all users.</p>
        </div>
        <div className="flex gap-1 rounded-full bg-surface2 p-1">
          {(['all', 'failed'] as const).map((id) => (
            <button key={id} onClick={() => setFilter(id)} className={cn('rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition', filter === id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>{id}</button>
          ))}
        </div>
      </div>
      <section className="card overflow-x-auto p-5">
        {loading && usage.length === 0 ? <p className="text-sm text-muted">Loading…</p> : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">When</th><th className="pb-2 pr-3">Operation</th><th className="pb-2 pr-3">Provider</th><th className="pb-2 pr-3">Model</th><th className="pb-2 pr-3">Status</th><th className="pb-2">Error</th>
              </tr>
            </thead>
            <tbody>
              {list.map((log) => (
                <tr key={log.id} className="border-t border-line align-top">
                  <td className="py-2.5 pr-3 text-muted">{formatDateTime(log.createdAtUtc)}</td>
                  <td className="py-2.5 pr-3 text-ink">{log.operation}</td>
                  <td className="py-2.5 pr-3 text-muted">{log.provider}</td>
                  <td className="py-2.5 pr-3 text-muted">{log.model ?? ''}</td>
                  <td className="py-2.5 pr-3"><span className={cn('font-semibold', log.status.toLowerCase() === 'success' ? 'text-emerald-600' : 'text-rose-600')}>{log.status}</span></td>
                  <td className="py-2.5 text-rose-600 dark:text-rose-400">{log.errorMessage ?? ''}</td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted">Nothing to show.</td></tr>}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
