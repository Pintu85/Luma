import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fetchAdminAnalyticsHealth } from '@/services/adminApi';
import type { AdminAnalyticsHealth } from '@/services/adminApi';
import { formatDateTime } from '@/lib/utils';

const ERROR_NAMES: Record<string, string> = {
  token_expired: 'Token expired or revoked',
  permission: 'Insights permission missing',
  rate_limited: 'Meta rate limit',
  unsupported: 'Metric not supported',
  no_insights: 'No insights returned',
  not_enough_data: 'Not enough data',
  failed: 'Meta error',
  network: 'Could not reach Meta',
};

/** Analytics integration health: connections and sync results. No users' metrics, captions or tokens. */
export function AdminAnalytics() {
  const [health, setHealth] = useState<AdminAnalyticsHealth | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAdminAnalyticsHealth().then(setHealth).catch((err) => setError(err instanceof Error ? err.message : 'Could not load health.'));
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Social analytics health</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Connected Meta accounts and how analytics syncing is going. Users' analytics numbers are not shown here.</p>

      {error && <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
      {!health && !error && <p className="text-sm text-muted">Loading…</p>}

      {health && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Instagram accounts" value={health.instagramConnected} sub={`${health.instagramNeedsReconnect} need reconnecting`} />
            <Stat label="Facebook Pages" value={health.facebookConnected} sub={`${health.facebookNeedsReconnect} need reconnecting`} />
            <Stat label="Accounts failing" value={health.accountsFailing} sub={`${health.totalFailures} failed syncs in total`} />
            <Stat label="Last successful sync" value={health.lastSuccessAtUtc ? formatDateTime(health.lastSuccessAtUtc) : 'Never'} sub="Across all accounts" />
          </div>

          <section className="card p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink"><AlertTriangle className="h-4 w-4 text-amber-500" /> Recent API errors</h2>
            {health.errors.length === 0 ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> No accounts are reporting errors.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {health.errors.map((e) => (
                  <span key={e.code} className="rounded-full border border-line px-3 py-1 text-xs text-ink">{ERROR_NAMES[e.code] ?? e.code}: <b>{e.accounts}</b></span>
                ))}
              </div>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-1.5 border-b border-line px-5 py-3 text-sm font-bold text-ink"><Activity className="h-4 w-4" /> Accounts with problems (latest 100)</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-surface2/60 text-[10px] uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th className="px-4 py-2">Platform</th>
                    <th className="px-4 py-2">Business</th>
                    <th className="px-4 py-2">Owner</th>
                    <th className="px-4 py-2">Connection</th>
                    <th className="px-4 py-2">Last error</th>
                    <th className="px-4 py-2">Last success</th>
                    <th className="px-4 py-2 text-right">Failures in a row</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {health.accounts.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">No problems reported.</td></tr>}
                  {health.accounts.map((a, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2 capitalize text-ink">{a.platform}</td>
                      <td className="px-4 py-2 text-ink">{a.businessName}</td>
                      <td className="px-4 py-2 text-muted">{a.ownerEmail}</td>
                      <td className="px-4 py-2 text-muted">{a.connectionStatus.replace('_', ' ')}</td>
                      <td className="px-4 py-2 text-muted">{a.lastErrorCode ? `${ERROR_NAMES[a.lastErrorCode] ?? a.lastErrorCode} · ${formatDateTime(a.lastErrorAtUtc)}` : '—'}</td>
                      <td className="px-4 py-2 text-muted">{a.lastSuccessAtUtc ? formatDateTime(a.lastSuccessAtUtc) : 'Never'}</td>
                      <td className="px-4 py-2 text-right text-ink">{a.consecutiveFailures}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub: string }) {
  return (
    <div className="card p-4">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className="mt-1.5 text-xl font-extrabold tracking-tight text-ink">{value}</div>
      <div className="mt-0.5 text-[11px] text-muted">{sub}</div>
    </div>
  );
}
