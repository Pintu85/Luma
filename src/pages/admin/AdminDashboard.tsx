import { Link, useOutletContext } from 'react-router-dom';
import { AlertCircle, Building2, FileText, Package, Plug, Sparkles, Users } from 'lucide-react';
import type { AdminData } from './AdminLayout';
import { AdminUsage } from './AdminUsage';
import { cn, formatDateTime } from '@/lib/utils';

export function AdminDashboard() {
  const { overview, usage, integrations, loading } = useOutletContext<AdminData>();
  const failureRate = overview && overview.aiRequests > 0 ? Math.round((overview.aiFailures / overview.aiRequests) * 100) : 0;
  const cards = overview ? [
    { label: 'Users', value: overview.users, icon: Users, to: '/admin/users' },
    { label: 'Businesses', value: overview.businesses, icon: Building2 },
    { label: 'Products', value: overview.products, icon: Package },
    { label: 'Content items', value: overview.content, icon: FileText },
    { label: 'AI requests', value: overview.aiRequests, icon: Sparkles },
    { label: 'AI failures', value: overview.aiFailures, icon: AlertCircle, hint: `${failureRate}% of requests` },
  ] : [];
  const configured = integrations.filter((item) => item.configured).length;
  const recentFailures = usage.filter((item) => item.status !== 'success' && item.status !== 'Success').slice(0, 5);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Dashboard</h1>
      <p className="mb-6 mt-1 text-sm text-muted">A quick read on the whole platform.</p>
      {loading && !overview && <p className="text-sm text-muted">Loading…</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const body = (
            <>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted"><card.icon className="h-4 w-4" aria-hidden="true" />{card.label}</div>
              <div className="mt-2 text-3xl font-extrabold text-ink">{card.value}</div>
              {card.hint && <div className="mt-1 text-xs text-muted">{card.hint}</div>}
            </>
          );
          return card.to
            ? <Link key={card.label} to={card.to} className="card p-5 transition hover:border-brand-200">{body}</Link>
            : <div key={card.label} className="card p-5">{body}</div>;
        })}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Integrations</h2>
            <Link to="/admin/integrations" className="text-xs font-bold text-brand-600 hover:underline">View all</Link>
          </div>
          <p className="mb-3 text-sm text-muted">{configured} of {integrations.length} configured</p>
          <ul className="space-y-1.5">
            {integrations.slice(0, 6).map((item) => (
              <li key={item.key} className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-2 text-ink"><Plug className="h-3.5 w-3.5 text-muted" aria-hidden="true" />{item.name}</span>
                <span className={cn('text-xs font-bold', item.configured ? 'text-emerald-600' : 'text-rose-600')}>{item.configured ? 'Ready' : 'Missing'}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Recent AI problems</h2>
          </div>
          {recentFailures.length === 0 ? <p className="text-sm text-muted">No recent failures.</p> : (
            <ul className="space-y-2.5">
              {recentFailures.map((item) => (
                <li key={item.id} className="text-sm">
                  <div className="font-semibold text-ink">{item.operation} · {item.provider}</div>
                  <div className="text-xs text-muted">{formatDateTime(item.createdAtUtc)}</div>
                  {item.errorMessage && <div className="text-xs text-rose-600 dark:text-rose-400">{item.errorMessage}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="mt-8"><AdminUsage /></div>
    </div>
  );
}
