import { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { AdminData } from './AdminLayout';

export function AdminIntegrations() {
  const { integrations, loading } = useOutletContext<AdminData>();
  const groups = useMemo(() => {
    const map = new Map<string, typeof integrations>();
    for (const item of integrations) map.set(item.group, [...(map.get(item.group) ?? []), item]);
    return [...map.entries()];
  }, [integrations]);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Integrations</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Which services are configured on the server. Key values are never shown.</p>
      {loading && integrations.length === 0 && <p className="text-sm text-muted">Loading…</p>}
      <div className="space-y-6">
        {groups.map(([group, items]) => (
          <section key={group}>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">{group}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <div key={item.key} className="card flex items-start gap-3 p-4">
                  {item.configured ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" aria-hidden="true" />}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{item.name}{item.testMode && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">TEST</span>}</p>
                    <p className="text-xs text-muted">{item.configured ? 'Configured' : 'Not configured'} · {item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
