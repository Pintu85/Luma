import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronLeft, Info, Loader2, Link2Off, RefreshCw, Share2 } from 'lucide-react';
import { FacebookGlyph } from '@/components/ui/FacebookGlyph';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';
import { cn, formatDateTime } from '@/lib/utils';
import {
  connectFacebookPage,
  disconnectFacebookAccount,
  getFacebookConnectUrl,
  getFacebookPendingPages,
  listFacebookAccounts,
  scheduledPostsBlockingDisconnect,
  type FacebookAccount,
  type FacebookPendingPage,
} from '@/services/facebookApi';
import { disconnectInstagram, getMetaConnectUrl, getMetaStatus, type MetaStatus } from '@/services/metaApi';
import { useAppStore } from '@/store/useAppStore';

const ERROR_MESSAGES: Record<string, string> = {
  cancelled: 'You cancelled the Facebook login. Nothing was connected.',
  no_pages: 'No manageable Facebook Pages were found. Check that you are an admin of a Page and granted pages_show_list.',
  exchange_failed: 'Meta rejected the Facebook login. Check META_APP_ID, META_APP_SECRET and the redirect URI, then try again.',
  invalid_state: 'The Facebook login session expired or was not valid. Start the connection again.',
  missing_code: 'Meta did not return an authorization code. Start the connection again.',
  access_denied: 'You denied the Facebook permissions. Connect again and grant pages_show_list, pages_manage_posts and pages_read_engagement.',
};

export function SocialAccounts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const toast = useAppStore((state) => state.toast);

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];
  const liveMode = authMode === 'api' && dataMode === 'real';

  const [accounts, setAccounts] = useState<FacebookAccount[]>([]);
  const [fbConfigured, setFbConfigured] = useState(false);
  const [metaStatus, setMetaStatus] = useState<MetaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectBusy, setConnectBusy] = useState(false);
  const [igBusy, setIgBusy] = useState(false);
  const [session, setSession] = useState<string | null>(null);
  const [pendingPages, setPendingPages] = useState<FacebookPendingPage[]>([]);
  const [pendingBusinessId, setPendingBusinessId] = useState<string | null>(null);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [connectingPageId, setConnectingPageId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<FacebookAccount | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [igDisconnectOpen, setIgDisconnectOpen] = useState(false);
  const [igDisconnecting, setIgDisconnecting] = useState(false);
  // Set when the server reports scheduled posts for the Page: the next confirm cancels them.
  const [scheduledBlocking, setScheduledBlocking] = useState<number | null>(null);
  const handledCallbackRef = useRef(false);

  const load = useCallback(async () => {
    if (!activeBusiness || !liveMode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [fb, meta] = await Promise.all([
        listFacebookAccounts(activeBusiness.id),
        getMetaStatus(activeBusiness.id).catch(() => null),
      ]);
      setFbConfigured(fb.configured);
      setAccounts(fb.accounts);
      setMetaStatus(meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load social accounts.');
    } finally {
      setLoading(false);
    }
  }, [activeBusiness, liveMode]);

  useEffect(() => {
    void load();
  }, [load]);

  // Handle the Facebook OAuth redirect: ?facebook=select&session=... or ?facebook=error&reason=...
  useEffect(() => {
    const result = searchParams.get('facebook');
    if (!result || handledCallbackRef.current) return;
    handledCallbackRef.current = true;

    const next = new URLSearchParams(searchParams);
    next.delete('facebook');
    next.delete('session');
    next.delete('reason');
    setSearchParams(next, { replace: true });

    if (result === 'error') {
      const reason = searchParams.get('reason') ?? 'unknown_error';
      toast(ERROR_MESSAGES[reason] ?? `Facebook connection failed: ${reason}`, 'error');
      return;
    }
    if (result === 'select') {
      const sid = searchParams.get('session');
      if (!sid) {
        toast('The Facebook login finished without a Page selection. Try again.', 'error');
        return;
      }
      setSession(sid);
      setPendingLoading(true);
      getFacebookPendingPages(sid)
        .then((res) => {
          setPendingPages(res.pages);
          setPendingBusinessId(res.businessId);
        })
        .catch((err) => {
          toast(err instanceof Error ? err.message : 'Could not load your Facebook Pages.', 'error');
          setSession(null);
        })
        .finally(() => setPendingLoading(false));
    }
  }, [searchParams, setSearchParams, toast]);

  const handleConnect = async () => {
    if (!activeBusiness) return;
    if (!liveMode) {
      toast('Sign in with the Luma API server and use Real data to connect a Facebook Page.', 'info');
      return;
    }
    setConnectBusy(true);
    try {
      const url = await getFacebookConnectUrl(activeBusiness.id);
      window.location.href = url;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start Facebook login.', 'error');
      setConnectBusy(false);
    }
  };

  const handleConnectInstagram = async () => {
    if (!liveMode) {
      toast('Sign in with the Luma API server and use Real data to connect Instagram.', 'info');
      return;
    }
    setIgBusy(true);
    try {
      const url = await getMetaConnectUrl(activeBusiness.id);
      window.location.href = url;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start Instagram login.', 'error');
      setIgBusy(false);
    }
  };

  const handleSelectPage = async (page: FacebookPendingPage) => {
    if (!session || !pendingBusinessId) return;
    setConnectingPageId(page.pageId);
    try {
      await connectFacebookPage(pendingBusinessId, session, page.pageId);
      setPendingPages((previous) =>
        previous.map((item) => (item.pageId === page.pageId ? { ...item, connected: true, needsReconnect: false } : item)),
      );
      toast(`Facebook Page "${page.name}" connected.`, 'success');
      if (pendingBusinessId === activeBusiness?.id) void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not connect that Page.', 'error');
    } finally {
      setConnectingPageId(null);
    }
  };

  const closeSelection = () => {
    setSession(null);
    setPendingPages([]);
    setPendingBusinessId(null);
  };

  const confirmDisconnect = async () => {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    try {
      const result = await disconnectFacebookAccount(disconnectTarget.id, scheduledBlocking !== null);
      setAccounts((previous) => previous.filter((item) => item.id !== disconnectTarget.id));
      const cancelled = result?.cancelledScheduled ?? 0;
      toast(
        cancelled > 0
          ? `Facebook Page "${disconnectTarget.pageName}" disconnected. ${cancelled} scheduled post(s) were cancelled.`
          : `Facebook Page "${disconnectTarget.pageName}" disconnected.`,
        'success',
      );
      setDisconnectTarget(null);
      setScheduledBlocking(null);
    } catch (err) {
      const blocking = scheduledPostsBlockingDisconnect(err);
      if (blocking !== null && scheduledBlocking === null) {
        // Keep the dialog open and ask again, now naming the posts that would be cancelled.
        setScheduledBlocking(blocking);
      } else {
        toast(err instanceof Error ? err.message : 'Could not disconnect the Page.', 'error');
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const confirmInstagramDisconnect = async () => {
    if (!activeBusiness) return;
    setIgDisconnecting(true);
    try {
      await disconnectInstagram(activeBusiness.id);
      setMetaStatus((previous) =>
        previous ? { ...previous, connected: false, hasInstagram: false, tokenStatus: null, expiresAtUtc: null } : previous,
      );
      toast('Instagram disconnected from this business.', 'success');
      setIgDisconnectOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not disconnect Instagram.', 'error');
    } finally {
      setIgDisconnecting(false);
    }
  };

  if (!activeBusiness) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }

  const instagramLinked = Boolean(metaStatus?.connected);
  const instagramNeedsReconnect = instagramLinked && Boolean(metaStatus?.tokenStatus) && metaStatus?.tokenStatus !== 'connected';
  const instagramConnected = Boolean(metaStatus?.connected && metaStatus.hasInstagram) && !instagramNeedsReconnect;

  return (
    <div>
      <PageHeader
        eyebrow="Connections"
        icon={Share2}
        title="Social Accounts"
        description={`Manage the Instagram account and Facebook Pages used for publishing and scheduling for ${activeBusiness.name}.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()} disabled={!liveMode || loading} loading={loading}>
              {!loading && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Refresh
            </Button>
            <Button onClick={() => void handleConnect()} loading={connectBusy} disabled={!liveMode}>
              {!connectBusy && <FacebookGlyph className="h-4 w-4" aria-hidden="true" />}
              {connectBusy ? 'Opening Facebook…' : 'Connect Facebook Page'}
            </Button>
          </>
        }
      />

      {!liveMode && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3.5 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <span>
            <span className="font-bold">Real data mode is off.</span> Sign in with the Luma API and switch to Real data in the top bar to connect accounts.
          </span>
        </div>
      )}

      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {session && (
        <section className="card mb-5 p-5 sm:p-6" aria-label="Select Facebook Pages">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Select Facebook Pages to connect</h2>
              <p className="mt-1 text-[13px] text-muted">
                These are the Pages you can manage. Connect each Page you want to publish from. You can add more than one.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={closeSelection}>Done</Button>
          </div>
          {pendingLoading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading your Pages…
            </div>
          ) : pendingPages.length === 0 ? (
            <p className="text-sm text-muted">No Pages were returned. Connect Facebook Page again.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pendingPages.map((page) => (
                <div key={page.pageId} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {page.pictureUrl ? (
                      <img src={page.pictureUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                        <FacebookGlyph className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-ink">{page.name}</div>
                      <div className="truncate text-[11px] text-muted">Page ID {page.pageId}</div>
                    </div>
                  </div>
                  {page.connected ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Connected
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => void handleSelectPage(page)}
                      loading={connectingPageId === page.pageId}
                      disabled={connectingPageId !== null}
                    >
                      {page.needsReconnect ? 'Reconnect' : 'Connect'}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Instagram */}
        <section className="card p-5 sm:p-6" aria-label="Instagram account">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-amber-400 text-white">
                <InstagramGlyph className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink">Instagram Business Account</h2>
                <p className="mt-0.5 text-[12.5px] text-muted">Instagram Login via Meta. Used for Instagram publishing and insights.</p>
              </div>
            </div>
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em]',
                instagramConnected ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', instagramConnected ? 'bg-emerald-500' : 'bg-amber-500')} aria-hidden="true" />
              {instagramConnected
                ? 'Connected'
                : instagramNeedsReconnect
                  ? 'Reconnect needed'
                  : metaStatus?.configured
                    ? 'Not connected'
                    : 'Not configured'}
            </span>
          </div>
          {instagramNeedsReconnect && (
            <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-relaxed text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              The Instagram connection has expired or is no longer valid. Reconnect Instagram before publishing.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void handleConnectInstagram()} loading={igBusy} disabled={!liveMode}>
              {!igBusy && <InstagramGlyph className="h-4 w-4" aria-hidden="true" />}
              {igBusy ? 'Opening Meta…' : instagramLinked ? 'Reconnect Instagram' : 'Connect Instagram'}
            </Button>
            {instagramLinked && (
              <Button variant="ghost" onClick={() => setIgDisconnectOpen(true)} disabled={!liveMode}>
                <Link2Off className="h-4 w-4" aria-hidden="true" />
                Disconnect
              </Button>
            )}
            <Link to="/instagram" className="inline-flex items-center rounded-xl px-3 py-2 text-[13px] font-bold text-brand-600 hover:underline dark:text-brand-300">
              Open Instagram Manager
            </Link>
          </div>
        </section>

        {/* Facebook Pages */}
        <section className="card p-5 sm:p-6" aria-label="Facebook Pages">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                <FacebookGlyph className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink">Facebook Pages</h2>
                <p className="mt-0.5 text-[12.5px] text-muted">Facebook Login with Pages API. Each Page has its own encrypted Page access token.</p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full bg-ink/[0.05] px-2.5 py-1 text-[10.5px] font-bold text-muted">
              {accounts.length} connected
            </span>
          </div>

          {!liveMode ? (
            <p className="mt-4 text-[13px] text-muted">Switch to Real data to view connected Facebook Pages.</p>
          ) : loading ? (
            <div className="mt-4 flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading connected Pages…
            </div>
          ) : !fbConfigured ? (
            <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3.5 py-3 text-[12.5px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
              Meta is not configured on the API server. Add <code className="rounded bg-black/5 px-1 dark:bg-white/10">META_APP_ID</code>,{' '}
              <code className="rounded bg-black/5 px-1 dark:bg-white/10">META_APP_SECRET</code> and{' '}
              <code className="rounded bg-black/5 px-1 dark:bg-white/10">META_REDIRECT_URI</code> (or{' '}
              <code className="rounded bg-black/5 px-1 dark:bg-white/10">FACEBOOK_REDIRECT_URI</code>) to the backend .env file, then restart the API.
            </div>
          ) : accounts.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center">
              <p className="text-sm font-bold text-ink">No Facebook Page connected</p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
                Click Connect Facebook Page to sign in with Facebook, choose the Pages you manage, and select the ones you want to publish from.
              </p>
              <Button size="sm" className="mt-3" onClick={() => void handleConnect()} loading={connectBusy} disabled={!liveMode}>
                <FacebookGlyph className="h-3.5 w-3.5" aria-hidden="true" />Connect Facebook Page
              </Button>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {accounts.map((account) => (
                <div key={account.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {account.pagePictureUrl ? (
                      <img src={account.pagePictureUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                        <FacebookGlyph className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-ink">Facebook - {account.pageName}</div>
                      <div className="mt-0.5 truncate text-[11px] text-muted">
                        Page ID {account.pageId} · connected {formatDateTime(account.connectedAtUtc)}
                        {account.tokenExpiresAtUtc ? ` · token expires ${formatDateTime(account.tokenExpiresAtUtc)}` : ' · token has no expiry'}
                      </div>
                      {account.status !== 'connected' && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 dark:text-rose-300">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {account.status === 'token_expired' ? 'Token expired. Reconnect this Page.' : `Status: ${account.status}`}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {account.status !== 'connected' && (
                      <Button size="sm" variant="secondary" onClick={() => void handleConnect()} loading={connectBusy} disabled={!liveMode}>
                        Reconnect
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setDisconnectTarget(account)} aria-label={`Disconnect ${account.pageName}`}>
                      <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
                      Disconnect
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {accounts.length > 0 && liveMode && (
            <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted">
              <ChevronLeft className="mt-0.5 hidden h-3.5 w-3.5" aria-hidden="true" />
              To reconnect a Page after a token error, click Connect Facebook Page, approve Facebook login again, then click Reconnect next to the Page in the selection list.
            </p>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        onClose={() => {
          if (disconnecting) return;
          setDisconnectTarget(null);
          setScheduledBlocking(null);
        }}
        onConfirm={() => void confirmDisconnect()}
        loading={disconnecting}
        title={disconnectTarget ? `Disconnect Facebook Page "${disconnectTarget.pageName}"?` : 'Disconnect Facebook Page?'}
        description={
          scheduledBlocking !== null
            ? `${scheduledBlocking} scheduled post(s) are waiting for this Page. Disconnecting will cancel them. They stay in your history as cancelled. Published posts on Facebook are not affected.`
            : 'The stored Page token is deleted and the Page is removed from Luma. Your post history is kept. Published posts on Facebook are not affected.'
        }
        confirmLabel={
          disconnecting
            ? 'Disconnecting…'
            : scheduledBlocking !== null
              ? `Cancel ${scheduledBlocking} post(s) and disconnect`
              : 'Disconnect Page'
        }
        cancelLabel="Keep connected"
      />

      <ConfirmDialog
        open={igDisconnectOpen}
        onClose={() => !igDisconnecting && setIgDisconnectOpen(false)}
        onConfirm={() => void confirmInstagramDisconnect()}
        loading={igDisconnecting}
        title="Disconnect Instagram from this business?"
        description="Luma deletes its stored Instagram token for this business. Posts already on Instagram are not affected. To remove Luma's access inside Meta too, remove the app in your Facebook Business Integrations settings."
        confirmLabel={igDisconnecting ? 'Disconnecting…' : 'Disconnect Instagram'}
        cancelLabel="Keep connected"
      />
    </div>
  );
}
