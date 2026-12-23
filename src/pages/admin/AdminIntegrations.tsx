import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { AdminData } from './AdminLayout';
import { saveAdminIntegration } from '@/services/adminApi';
import type { AdminIntegration } from '@/services/adminApi';
import { cn } from '@/lib/utils';

const SOURCE_LABEL = { admin: 'Set in admin panel', environment: 'From server environment', none: 'Not set' } as const;

function IntegrationCard({ item, onSaved }: { item: AdminIntegration; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = Object.keys(draft).length > 0;

  const submit = async (values: Record<string, string>, success: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await saveAdminIntegration(item.key, values);
      setDraft({});
      await onSaved();
      setMessage({ ok: true, text: success });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-5">
      <div className="flex items-start gap-3">
        {item.configured ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" aria-hidden="true" />}
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-ink">
            {item.name}
            {item.testMode && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">TEST</span>}
          </h3>
          <p className="text-xs text-muted">{item.configured ? 'Working' : 'Not configured'} · {item.detail}</p>
          {item.description && <p className="mt-1 text-xs text-muted">{item.description}</p>}
        </div>
      </div>

      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => { event.preventDefault(); if (dirty) void submit(draft, 'Saved. The change is live.'); }}
      >
        {item.fields.map((field) => (
          <div key={field.key}>
            <label className="flex items-center justify-between text-xs font-bold text-ink" htmlFor={`${item.key}-${field.key}`}>
              <span>{field.label}</span>
              <span className={cn('font-semibold', field.source === 'admin' ? 'text-brand-600' : 'text-muted')}>{SOURCE_LABEL[field.source]}</span>
            </label>
            <input
              id={`${item.key}-${field.key}`}
              type={field.secret ? 'password' : 'text'}
              autoComplete="off"
              spellCheck={false}
              value={draft[field.key] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [field.key]: e.target.value }))}
              placeholder={field.hasValue ? (field.secret ? `${field.preview}  (leave blank to keep)` : field.preview) : 'Not set'}
              className="input mt-1 w-full font-mono text-xs"
            />
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted">
              <span>{field.hint}</span>
              {field.source === 'admin' && (
                <button type="button" disabled={busy} onClick={() => void submit({ [field.key]: '' }, 'Override removed.')} className="shrink-0 font-bold text-rose-600 hover:underline">
                  Remove override
                </button>
              )}
            </div>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={!dirty || busy} className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs disabled:opacity-50">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}Save
          </button>
          {message && <span role="status" className={cn('text-xs font-semibold', message.ok ? 'text-emerald-600' : 'text-rose-600')}>{message.text}</span>}
        </div>
      </form>
    </section>
  );
}

export function AdminIntegrations() {
  const { integrations, loading, reload } = useOutletContext<AdminData>();
  const groups = useMemo(() => {
    const map = new Map<string, AdminIntegration[]>();
    for (const item of integrations) map.set(item.group, [...(map.get(item.group) ?? []), item]);
    return [...map.entries()];
  }, [integrations]);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Integrations</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        API keys and credentials for the whole platform. Saved values are encrypted and apply immediately. Secrets are never shown again after saving.
        A value saved here wins over the server environment; removing it falls back to the environment.
      </p>
      {loading && integrations.length === 0 && <p className="text-sm text-muted">Loading…</p>}
      <div className="space-y-8">
        {groups.map(([group, items]) => (
          <div key={group}>
            <h2 className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-[0.14em] text-muted">{group}</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {items.map((item) => <IntegrationCard key={item.key} item={item} onSaved={reload} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
