import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { AdminData } from './AdminLayout';

export function AdminUsers() {
  const { users, loading } = useOutletContext<AdminData>();
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? users.filter((u) => `${u.email} ${u.fullName}`.toLowerCase().includes(q)) : users;
  }, [users, query]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Users</h1>
          <p className="mt-1 text-sm text-muted">{users.length} accounts on the platform.</p>
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" aria-label="Search users" className="input w-full sm:w-72" />
      </div>
      <section className="card overflow-x-auto p-5">
        {loading && users.length === 0 ? <p className="text-sm text-muted">Loading…</p> : (
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">Name</th><th className="pb-2 pr-3">Email</th>
                <th className="pb-2 pr-3 text-right">AI credits</th><th className="pb-2 pr-3 text-right">Businesses</th><th className="pb-2">Role</th>
              </tr>
            </thead>
            <tbody>
              {list.map((user) => (
                <tr key={user.id} className="border-t border-line">
                  <td className="py-2.5 pr-3 font-semibold text-ink">{user.fullName}</td>
                  <td className="py-2.5 pr-3 text-muted">{user.email}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-ink">{user.credits}</td>
                  <td className="py-2.5 pr-3 text-right text-ink">{user.businesses}</td>
                  <td className="py-2.5"><span className={user.isAdmin ? 'rounded-full bg-brand-500/10 px-2.5 py-1 text-[11px] font-bold text-brand-700 dark:text-brand-200' : 'text-muted'}>{user.isAdmin ? 'Admin' : 'User'}</span></td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted">No users match.</td></tr>}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
