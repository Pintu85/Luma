import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Share2 } from 'lucide-react';
import { FacebookGlyph } from '@/components/ui/FacebookGlyph';
import { getMetaStatus, type MetaStatus } from '@/services/metaApi';
import { listFacebookAccounts, type FacebookAccount } from '@/services/facebookApi';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';
import { cn } from '@/lib/utils';

export interface PublishDestinationSelection {
  instagram: boolean;
  facebookPageIds: string[];
}

export interface DestinationPickerProps {
  businessId: string;
  value: PublishDestinationSelection;
  onChange: (next: PublishDestinationSelection) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Unified publishing destination picker. Lists the Instagram Business account and every
 * Facebook Page connected to the active business. Used by the post and reel composers.
 */
export function DestinationPicker({ businessId, value, onChange, disabled, className }: DestinationPickerProps) {
  const [status, setStatus] = useState<MetaStatus | null>(null);
  const [accounts, setAccounts] = useState<FacebookAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([
      getMetaStatus(businessId).catch(() => null),
      listFacebookAccounts(businessId).catch((err) => {
        throw err;
      }),
    ])
      .then(([meta, fb]) => {
        if (cancelled) return;
        setStatus(meta);
        setAccounts(fb.accounts.filter((account) => account.status === 'connected'));
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load social accounts.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  const togglePage = (id: string) => {
    const next = value.facebookPageIds.includes(id)
      ? value.facebookPageIds.filter((item) => item !== id)
      : [...value.facebookPageIds, id];
    onChange({ ...value, facebookPageIds: next });
  };

  const instagramConnected = status?.connected && status.hasInstagram;

  return (
    <div className={cn('rounded-2xl border border-line bg-surface2/40 p-4', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-[13px] font-bold text-ink">Publishing accounts</div>
          <div className="mt-0.5 text-[11.5px] text-muted">Pick one or more destinations. Each platform gets its own validated payload.</div>
        </div>
        <Link to="/social-accounts" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-brand-600 hover:underline dark:text-brand-300">
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />Manage accounts
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-xs text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Loading connected accounts…
        </div>
      ) : error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>
      ) : (
        <div className="space-y-2">
          <label
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 transition',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-line accent-brand-600"
              checked={value.instagram}
              disabled={disabled}
              onChange={(event) => onChange({ ...value, instagram: event.target.checked })}
            />
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-fuchsia-500 to-amber-400 text-white">
                <InstagramGlyph className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-ink">Instagram Business Account</span>
                <span className="block text-[11px] text-muted">
                  {instagramConnected ? 'Connected for Instagram publishing and insights.' : status?.configured ? 'Not connected yet. Connect it on the Social Accounts page.' : 'Meta is not configured on the API server.'}
                </span>
              </span>
            </span>
          </label>

          {accounts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-3 py-2.5 text-[12px] leading-relaxed text-muted">
              No Facebook Pages are connected to this business yet.{' '}
              <Link to="/social-accounts" className="font-bold text-brand-600 hover:underline dark:text-brand-300">Connect a Facebook Page</Link>
              {' '}to publish here.
            </p>
          ) : (
            accounts.map((account) => {
              const checked = value.facebookPageIds.includes(account.id);
              return (
                <label
                  key={account.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition',
                    checked ? 'border-blue-300 bg-blue-50/60 dark:border-blue-500/40 dark:bg-blue-500/10' : 'border-line bg-surface',
                    disabled && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-line accent-blue-600"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => togglePage(account.id)}
                  />
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    {account.pagePictureUrl ? (
                      <img src={account.pagePictureUrl} alt="" className="h-7 w-7 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                        <FacebookGlyph className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">Facebook - {account.pageName}</span>
                      <span className="block truncate text-[11px] text-muted">Page ID {account.pageId}</span>
                    </span>
                  </span>
                </label>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
