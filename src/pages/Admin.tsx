import { useCallback, useEffect, useState } from 'react';
import { Shield, Users, Package, Building2, Sparkles, AlertCircle, Plug, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAppStore } from '@/store/useAppStore';
import { fetchAdminOverview, fetchAdminUsers, fetchAdminUsage, fetchAdminIntegrations } from '@/services/adminApi';
import type { AdminOverview, AdminUser, AdminUsage, AdminIntegration } from '@/services/adminApi';

export function Admin() {
  const authMode = useAppStore((state) => state.authMode);
  const apiMode = authMode === 'api';
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usage, setUsage] = useState<AdminUsage[]>([]);
  const [integrations, setIntegrations] = useState<AdminIntegration[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAdmin = useCallback(async () => {
    if (!apiMode) {
      setError('Admin dashboard needs the Luma API. Sign in with the server.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [o, u, g, i] = await Promise.all([fetchAdminOverview(), fetchAdminUsers(), fetchAdminUsage(50), fetchAdminIntegrations()]);
      setOverview(o);
      setUsers(u);
      setUsage(g);
      setIntegrations(i);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const cards = overview
    ? [
        { label: 'Users', value: overview.users, icon: Users },
        { label: 'Businesses', value: overview.businesses, icon: Building2 },
        { label: 'Products', value: overview.products, icon: Package },
        { label: 'AI requests', value: overview.aiRequests, icon: Sparkles },
        { label: 'AI failures', value: overview.aiFailures, icon: AlertCircle },
      ]
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        icon={Shield}
        title="Admin dashboard"
        description="Server-wide overview. Admin role required."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void loadAdmin()} loading={loading} disabled={!apiMode}>
            {!loading && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            Refresh
          </Button>
        }
      />

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && <p className="text-sm text-muted">Loading…</p>}

      {overview && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="card p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {card.label}
                </div>
                <div className="mt-2 text-2xl font-extrabold text-ink">{card.value}</div>
              </div>
            );
          })}
        </div>
      )}

      {users.length > 0 && (
        <section className="card mb-6 overflow-x-auto p-5">
          <h2 className="mb-3 text-base font-bold text-ink">Users</h2>
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">Email</th>
                <th className="pb-2 pr-3">Name</th>
                <th className="pb-2 pr-3 text-right">Credits</th>
                <th className="pb-2 pr-3 text-right">Businesses</th>
                <th className="pb-2">Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-line">
                  <td className="py-2 pr-3 text-ink">{user.email}</td>
                  <td className="py-2 pr-3 text-muted">{user.fullName}</td>
                  <td className="py-2 pr-3 text-right font-semibold text-ink">{user.credits}</td>
                  <td className="py-2 pr-3 text-right text-ink">{user.businesses}</td>
                  <td className="py-2 text-muted">{user.isAdmin ? 'Admin' : 'User'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {usage.length > 0 && (
        <section className="card overflow-x-auto p-5">
          <h2 className="mb-3 text-base font-bold text-ink">Recent AI usage</h2>
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">When</th>
                <th className="pb-2 pr-3">Operation</th>
                <th className="pb-2 pr-3">Provider</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2">Error</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((log) => (
                <tr key={log.id} className="border-t border-line">
                  <td className="py-2 pr-3 text-muted">{new Date(log.createdAtUtc).toLocaleString()}</td>
                  <td className="py-2 pr-3 text-ink">{log.operation}</td>
                  <td className="py-2 pr-3 text-muted">{log.provider}</td>
                  <td className="py-2 pr-3 text-ink">{log.status}</td>
                  <td className="py-2 text-rose-600 dark:text-rose-400">{log.errorMessage ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {integrations.length > 0 && (
        <section className="card overflow-x-auto p-5">
          <h2 className="mb-3 text-base font-bold text-ink">API integrations</h2>
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <th className="pb-2 pr-3">Integration</th>
                <th className="pb-2 pr-3">Group</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              {integrations.map((item) => (
                <tr key={item.key} className="border-t border-line">
                  <td className="py-2 pr-3 text-ink">
                    <span className="inline-flex items-center gap-2">
                      <Plug className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      {item.name}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-muted">{item.group}</td>
                  <td className="py-2 pr-3">
                    <span className={item.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {item.configured ? 'Configured' : 'Not configured'}
                    </span>
                  </td>
                  <td className="py-2 text-muted">{item.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
