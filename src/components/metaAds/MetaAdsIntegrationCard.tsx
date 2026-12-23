import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Megaphone } from 'lucide-react';
import { errorMessage } from '@/lib/utils';
import { accountProblem, fetchMetaAdsStatus, type MetaAdsStatus } from '@/services/metaAdsApi';
import { useAppStore } from '@/store/useAppStore';

/** Settings → Integrations card: Meta Ads connection summary with a link to manage ad accounts. */
export function MetaAdsIntegrationCard() {
  const authMode = useAppStore((s) => s.authMode);
  const businessId = useAppStore((s) => s.activeBusinessId);
  const [status, setStatus] = useState<MetaAdsStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authMode !== 'api' || !businessId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchMetaAdsStatus(businessId)
      .then((s) => !cancelled && setStatus(s))
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [authMode, businessId]);

  let summary: string;
  if (authMode !== 'api') summary = 'Sign in with the Luma API to connect a Meta ad account.';
  else if (!businessId) summary = 'Create a business first, then connect its Meta ad account.';
  else if (loading) summary = 'Checking Meta Ads…';
  else if (error) summary = error;
  else if (!status) summary = '';
  else if (!status.configured) summary = 'Meta Ads is not configured on the server yet.';
  else if (status.accounts.length === 0)
    summary = 'Not connected. Connect an ad account to see spend and results and to manage campaigns.';
  else {
    const problems = status.accounts.filter((a) => accountProblem(a)).length;
    summary =
      `${status.accounts.length} ad account${status.accounts.length === 1 ? '' : 's'} connected` +
      ` (plan allows ${status.maxAdAccounts}).` +
      (problems > 0 ? ` ${problems} need${problems === 1 ? 's' : ''} attention.` : '');
  }

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
          <Megaphone className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold tracking-tight text-ink">Meta Ads</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs leading-relaxed text-muted">
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {summary}
          </p>
          <p className="mt-1 text-xs text-muted">
            Ad spend is billed by Meta to your ad account. It is separate from your Luma plan and AI credits.
          </p>
        </div>
        {authMode === 'api' && businessId && (
          <Link to="/meta-ads/accounts" className="btn-secondary text-sm">
            Manage ad accounts
          </Link>
        )}
      </div>
    </div>
  );
}
