import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import type { AdminData } from './AdminLayout';
import { fetchAdminImageUsage, saveAdminIntegration } from '@/services/adminApi';
import type { AdminImageUsage, AdminIntegration } from '@/services/adminApi';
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

/** Today's Cloudflare image use against Luma's own cap. The Cloudflare dashboard stays the source of truth. */
function ImageUsageCard({ refreshKey }: { refreshKey: number }) {
  const [usage, setUsage] = useState<AdminImageUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setUsage(await fetchAdminImageUsage());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image usage.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, refreshKey]);

  if (!usage) return error ? <p className="mb-6 text-xs text-rose-600">{error}</p> : null;
  const percent = usage.budget > 0 ? Math.min(100, Math.round((usage.estimatedNeurons / usage.budget) * 100)) : 100;
  const tone = percent >= 100 ? 'bg-rose-500' : percent >= usage.warnAtPercent ? 'bg-amber-500' : 'bg-emerald-500';
  const resets = new Date(usage.resetsAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <section className="card mb-8 p-5" aria-labelledby="image-usage-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="image-usage-title" className="text-sm font-bold text-ink">AI images today (Cloudflare Workers AI)</h2>
          <p className="text-xs text-muted">
            Active provider: <span className="font-semibold text-ink">{usage.provider}</span>
            {usage.provider !== 'cloudflare' && ' (the Cloudflare cap applies only while Cloudflare is the provider)'}
          </p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline disabled:opacity-50">
          <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} aria-hidden="true" />Refresh
        </button>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuemin={0} aria-valuemax={usage.budget} aria-valuenow={usage.estimatedNeurons} aria-label="Neurons used today">
        <div className={cn('h-full rounded-full', tone)} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-xs text-ink">
        <span className="font-bold">{usage.estimatedNeurons.toLocaleString()}</span> of {usage.budget.toLocaleString()} neurons (Luma's cap) ·{' '}
        {usage.imagesToday} images · about {usage.imagesLeft} left · resets {resets} (00:00 UTC)
      </p>
      <p className="mt-1 text-[11px] text-muted">
        Cloudflare's free allowance is {usage.freeDailyNeurons.toLocaleString()} neurons a day (about {usage.neuronsPerImage} per image). Luma stops at its cap and emails admins at {usage.warnAtPercent}% and at the cap.
        This is an estimate from Luma's own records; the Cloudflare dashboard (AI → Workers AI) shows the real figure and any other use on the account.
      </p>
    </section>
  );
}

export function AdminIntegrations() {
  const { integrations, loading, reload } = useOutletContext<AdminData>();
  const [usageKey, setUsageKey] = useState(0);
  const reloadAll = useCallback(async () => { await reload(); setUsageKey((k) => k + 1); }, [reload]);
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
      <ImageUsageCard refreshKey={usageKey} />
      {loading && integrations.length === 0 && <p className="text-sm text-muted">Loading…</p>}
      <div className="space-y-8">
        {groups.map(([group, items]) => (
          <div key={group}>
            <h2 className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-[0.14em] text-muted">{group}</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {items.map((item) => <IntegrationCard key={item.key} item={item} onSaved={reloadAll} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
