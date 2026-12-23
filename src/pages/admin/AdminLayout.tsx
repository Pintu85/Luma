import { useCallback, useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, CreditCard, LayoutDashboard, LogOut, Music, Plug, RefreshCw, ShieldCheck, Users, HardDrive } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { adminLogout, fetchAdminIntegrations, readAdminSession, fetchAdminOverview, fetchAdminUsage, fetchAdminUsers } from '@/services/adminApi';
import type { AdminIntegration, AdminOverview, AdminUsage, AdminUser } from '@/services/adminApi';
import { cn } from '@/lib/utils';

export interface AdminData {
  overview: AdminOverview | null;
  users: AdminUser[];
  usage: AdminUsage[];
  integrations: AdminIntegration[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
}

const MODULES = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users, end: false },
  { to: '/admin/integrations', label: 'Integrations', icon: Plug, end: false },
  { to: '/admin/billing', label: 'Billing', icon: CreditCard, end: false },
  { to: '/admin/media', label: 'Media', icon: HardDrive, end: false },
  { to: '/admin/music', label: 'Music', icon: Music, end: false },
  { to: '/admin/analytics', label: 'Social health', icon: Activity, end: false },
];

/** A standalone admin shell: own sidebar, own header, no customer navigation. */
export function AdminLayout() {
  const navigate = useNavigate();
  const session = readAdminSession();
  const apiMode = Boolean(session);
  const logout = () => { void adminLogout(); navigate('/admin/login', { replace: true }); };
  const [data, setData] = useState<Omit<AdminData, 'reload' | 'loading' | 'error'>>({ overview: null, users: [], usage: [], integrations: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!apiMode) { return; }
    setLoading(true);
    setError('');
    try {
      const [overview, users, usage, integrations] = await Promise.all([fetchAdminOverview(), fetchAdminUsers(), fetchAdminUsage(100), fetchAdminIntegrations()]);
      setData({ overview, users, usage, integrations });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => { void reload(); }, [reload]);

  if (!session) return <Navigate to="/admin/login" replace />;

  const context: AdminData = { ...data, loading, error, reload };

  return (
    <div className="min-h-screen text-ink lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-2 px-5 py-4 lg:block">
          <Logo />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-200 lg:mt-3">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />Admin panel
          </span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0" aria-label="Admin modules">
          {MODULES.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn(
                'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                isActive ? 'bg-brand-500 text-white shadow-sm' : 'text-muted hover:bg-surface2 hover:text-ink',
              )}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" />{item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3 sm:px-8">
          <p className="text-sm font-semibold text-muted">Signed in as admin.</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void reload()}
              disabled={!apiMode || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-ink transition hover:border-brand-200 disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />Refresh
            </button>
            <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-ink transition hover:border-rose-300 hover:text-rose-600">
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />Sign out
            </button>
          </div>
        </header>
        <main className="px-5 py-6 sm:px-8">
          {error && (
            <div role="alert" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>
          )}
          <Outlet context={context} />
        </main>
      </div>
    </div>
  );
}
