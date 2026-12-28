import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  CalendarDays,
  Camera,
  ExternalLink,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  Info,
  MessageCircle,
  MousePointerClick,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import instagramSeed from '@/data/instagram.json';
import { getMetaConnectUrl, getMetaInsights, getMetaMedia, getMetaProfile, getMetaStatus } from '@/services/metaApi';
import type { MetaInstagramMedia, MetaInstagramProfile, MetaInsightsResponse } from '@/services/metaApi';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';
import { PostCreative } from '@/components/creative/PostCreative';
import { ReelCover } from '@/components/creative/ReelCover';
import { cn, formatCompact, formatDate, formatDateTime, formatNumber, instagramHandle, safeColor } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { ContentItem, InstagramProfile } from '@/types';

const demoProfiles = (instagramSeed as unknown as { profiles: InstagramProfile[] }).profiles;

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function simulatedMetrics(item: ContentItem, profile: InstagramProfile) {
  const hash = hashString(item.id);
  const reach = 1600 + (hash % 5200) + Math.round(profile.followers * 0.05);
  const rate = Math.max(1.2, profile.engagementRate - 1.3 + (hash % 28) / 10);
  return { reach, rate, engagements: Math.round((reach * rate) / 100) };
}

function fallbackDemoProfile(businessId: string, username: string, bio: string, postCount: number): InstagramProfile {
  return {
    businessId,
    username,
    followers: 0,
    following: 0,
    postsCount: postCount,
    engagementRate: 0,
    reach: 0,
    profileVisits: 0,
    websiteClicks: 0,
    followerGrowth: 0,
    bio,
    history: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({ day, engagement: 0, reach: 0 })),
  };
}

function ChartTip({ active, payload, label, suffix }: any) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-lift">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="mt-1 text-sm font-bold text-ink">
        {suffix === '%' ? `Engagement rate: ${Number(payload[0].value).toFixed(1)}%` : `Reach: ${formatNumber(Number(payload[0].value))}`}
      </div>
    </div>
  );
}

export function InstagramManager() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const setDataMode = useAppStore((state) => state.setDataMode);
  const toast = useAppStore((state) => state.toast);

  const [metaBusy, setMetaBusy] = useState(false);
  const [metaStatus, setMetaStatus] = useState<{ configured: boolean; connected: boolean; hasInstagram: boolean } | null>(null);
  const [igProfile, setIgProfile] = useState<MetaInstagramProfile | null>(null);
  const [igMedia, setIgMedia] = useState<MetaInstagramMedia[]>([]);
  const [igInsights, setIgInsights] = useState<MetaInsightsResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const handledMetaCallbackRef = useRef(false);

  const apiMode = authMode === 'api';
  const isDemoData = dataMode === 'demo';

  const loadMeta = async (cancelledRef?: { cancelled: boolean }) => {
    const status = await getMetaStatus(activeBusinessId);
    if (cancelledRef?.cancelled) return;
    setMetaStatus({
      configured: status.configured,
      connected: status.connected,
      hasInstagram: status.hasInstagram,
    });
    if (status.connected && status.hasInstagram) {
      setProfileLoading(true);
      try {
        const [profileRes, mediaRes, insightsRes] = await Promise.all([
          getMetaProfile(activeBusinessId).catch(() => null),
          getMetaMedia(activeBusinessId, 12).catch(() => null),
          getMetaInsights(activeBusinessId).catch(() => null),
        ]);
        if (cancelledRef?.cancelled) return;
        setIgProfile(profileRes?.profile ?? null);
        setIgMedia(mediaRes?.items ?? []);
        setIgInsights(insightsRes);
      } finally {
        if (!cancelledRef?.cancelled) setProfileLoading(false);
      }
    } else {
      setIgProfile(null);
      setIgMedia([]);
      setIgInsights(null);
    }
  };

  useEffect(() => {
    if (!apiMode || isDemoData) return;
    const ref = { cancelled: false };
    loadMeta(ref).catch(() => {
      if (!ref.cancelled) {
        setMetaStatus(null);
        setIgProfile(null);
        setIgMedia([]);
        setIgInsights(null);
      }
    });
    return () => {
      ref.cancelled = true;
    };
  }, [apiMode, isDemoData, activeBusinessId]);

  useEffect(() => {
    const result = searchParams.get('meta');
    if (!result || handledMetaCallbackRef.current) return;
    handledMetaCallbackRef.current = true;
    if (result === 'connected') {
      const hasIg = searchParams.get('ig') === '1';
      toast(
        hasIg
          ? 'Instagram account connected via Meta.'
          : 'Meta connected, but no linked Instagram Business account was found on your Facebook Pages.',
        hasIg ? 'success' : 'info',
      );
      if (apiMode) {
        setDataMode('real');
        loadMeta().catch(() => undefined);
      }
    } else if (result === 'error') {
      const reason = searchParams.get('reason') ?? 'unknown_error';
      toast(`Meta connection failed: ${reason}`, 'error');
    }
    const next = new URLSearchParams(searchParams);
    next.delete('meta');
    next.delete('ig');
    next.delete('reason');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, apiMode, toast, setDataMode]);

  const handleConnectMeta = async () => {
    if (isDemoData) {
      toast('Switch to Real data in Settings (or top bar) before connecting Instagram.', 'info');
      return;
    }
    if (!apiMode) {
      toast('Sign in with the Luma API server to connect Instagram.', 'info');
      return;
    }
    setMetaBusy(true);
    try {
      const status = await getMetaStatus(activeBusinessId);
      setMetaStatus({
        configured: status.configured,
        connected: status.connected,
        hasInstagram: status.hasInstagram,
      });
      if (!status.configured) {
        toast('Meta is not configured on the API server.', 'info');
        return;
      }
      const url = await getMetaConnectUrl(activeBusinessId);
      window.location.href = url;
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not connect to Meta.', 'error');
    } finally {
      setMetaBusy(false);
    }
  };

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];
  if (!activeBusiness) {
    return (
      <div className="card p-8 text-center text-sm text-muted">
        No business profile found. Create one in{' '}
        <button type="button" onClick={() => navigate('/business')} className="font-bold text-brand-600 underline dark:text-brand-300">
          My Business
        </button>.
      </div>
    );
  }

  const published = ([...posts, ...reels] as ContentItem[])
    .filter((item) => item.businessId === activeBusiness.id && item.status === 'published')
    .sort((a, b) => new Date(b.publishedAt ?? b.updatedAt).getTime() - new Date(a.publishedAt ?? a.updatedAt).getTime());

  const demoProfile =
    demoProfiles.find((item) => item.businessId === activeBusiness.id) ??
    demoProfiles[0] ??
    fallbackDemoProfile(activeBusiness.id, instagramHandle(activeBusiness.instagram) || 'yourbrand', activeBusiness.description, published.length);

  const isLive = !isDemoData && Boolean(metaStatus?.connected && metaStatus?.hasInstagram);

  const displayName = isDemoData ? activeBusiness.name : igProfile?.name || activeBusiness.name;
  const displayUsername = isDemoData
    ? demoProfile.username
    : igProfile?.username || instagramHandle(activeBusiness.instagram) || 'not-linked';
  const displayBio = isDemoData ? demoProfile.bio : igProfile?.biography ?? activeBusiness.description;
  const followersCount = isDemoData ? demoProfile.followers : igProfile?.followersCount ?? 0;
  const followsCount = isDemoData ? demoProfile.following : igProfile?.followsCount ?? 0;
  const mediaCount = isDemoData ? demoProfile.postsCount : igProfile ? igProfile.mediaCount : published.length;

  const colorA = safeColor(activeBusiness.brandColors[0] ?? '#6d4aff', '#6d4aff');
  const colorB = safeColor(activeBusiness.brandColors[1] ?? '#b9a5ff', '#b9a5ff');

  const engagementRateReal =
    igInsights?.available && igInsights.reach > 0
      ? `${((igInsights.accountsEngaged / igInsights.reach) * 100).toFixed(1)}%`
      : igInsights?.available
        ? '0.0%'
        : '—';

  const tiles = isDemoData
    ? [
        { label: 'Engagement rate', value: `${demoProfile.engagementRate.toFixed(1)}%`, helper: 'Sample · last 7 days', icon: TrendingUp, iconClass: 'bg-brand-500/10 text-brand-600 dark:text-brand-300' },
        { label: 'Reach', value: formatCompact(demoProfile.reach), helper: 'Sample · accounts reached', icon: Users, iconClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-300' },
        { label: 'Profile visits', value: formatNumber(demoProfile.profileVisits), helper: 'Sample · profile opens', icon: Eye, iconClass: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300' },
        { label: 'Website clicks', value: formatNumber(demoProfile.websiteClicks), helper: 'Sample · link in bio taps', icon: MousePointerClick, iconClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
      ]
    : [
        { label: 'Engagement rate', value: engagementRateReal, helper: igInsights?.available ? 'Engaged / reach · last 7 days' : 'Reconnect to grant insights', icon: TrendingUp, iconClass: 'bg-brand-500/10 text-brand-600 dark:text-brand-300' },
        { label: 'Reach', value: igInsights?.available ? formatCompact(igInsights.reach) : '—', helper: igInsights?.available ? 'Accounts reached · last 7 days' : 'Reconnect to grant insights', icon: Users, iconClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-300' },
        { label: 'Profile visits', value: igInsights?.available ? formatNumber(igInsights.profileViews) : '—', helper: igInsights?.available ? 'Profile views · last 7 days' : 'Reconnect to grant insights', icon: Eye, iconClass: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300' },
        { label: 'Website clicks', value: igInsights?.available ? formatNumber(igInsights.websiteClicks) : '—', helper: igInsights?.available ? 'Link in bio taps · last 7 days' : 'Reconnect to grant insights', icon: MousePointerClick, iconClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
      ];

  const showRealMedia = isLive && igMedia.length > 0;

  return (
    <div>
      <PageHeader
        eyebrow="Channel insights"
        icon={Camera}
        title="Instagram Manager"
        description={
          isDemoData
            ? `Viewing sample Instagram data for ${activeBusiness.name}. Switch to Real data anytime.`
            : isLive && igProfile?.username
              ? `Connected to @${igProfile.username} via Meta Graph API.`
              : `Manage the Instagram connection for ${activeBusiness.name}.`
        }
        actions={
          <Button variant="secondary" onClick={() => void handleConnectMeta()} loading={metaBusy}>
            {!metaBusy && <InstagramGlyph className="h-4 w-4" aria-hidden="true" />}
            {metaBusy ? 'Connecting…' : isDemoData ? 'Demo mode' : metaStatus?.connected ? 'Reconnect Instagram' : 'Connect Instagram'}
          </Button>
        }
      />

      {isDemoData ? (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3.5 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>
              <span className="font-bold">Demo data mode.</span> Showing built-in sample metrics from <code className="rounded bg-black/5 px-1 py-0.5 text-[11px] dark:bg-white/10">instagram.json</code>. Your live Meta connection is untouched.
            </span>
          </div>
          {apiMode && (
            <Button size="sm" variant="secondary" onClick={() => setDataMode('real')} className="shrink-0">
              Switch to Real data
            </Button>
          )}
        </div>
      ) : metaStatus?.connected ? (
        <div
          className={cn(
            'mb-5 flex flex-col gap-3 rounded-2xl border px-4 py-3.5 text-[13px] leading-relaxed sm:flex-row sm:items-center sm:justify-between',
            metaStatus.hasInstagram
              ? 'border-emerald-200/70 bg-emerald-50/80 text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-100'
              : 'border-amber-200/70 bg-amber-50/80 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100',
          )}
        >
          <div className="flex items-start gap-2.5">
            <Info
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                metaStatus.hasInstagram ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300',
              )}
              aria-hidden="true"
            />
            <span>
              {metaStatus.hasInstagram ? (
                <>
                  <span className="font-bold">Meta connected.</span>{' '}
                  {igProfile?.username
                    ? `Linked to @${igProfile.username} for publishing and live data.`
                    : 'Your Instagram Business account is linked for publishing.'}
                </>
              ) : (
                <>
                  <span className="font-bold">Meta connected (no Instagram account found).</span> Make sure your Instagram Business account is linked to a Facebook Page you approved during login, then reconnect.
                </>
              )}
            </span>
          </div>
          <span
            className={cn(
              'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] shadow-soft dark:bg-white/[0.06]',
              metaStatus.hasInstagram ? 'text-emerald-700 dark:text-emerald-200' : 'text-amber-700 dark:text-amber-200',
            )}
          >
            <span
              className={cn('h-1.5 w-1.5 rounded-full', metaStatus.hasInstagram ? 'bg-emerald-500' : 'bg-amber-500')}
              aria-hidden="true"
            />
            {metaStatus.hasInstagram ? 'Connected' : 'No IG linked'}
          </span>
        </div>
      ) : (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3.5 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>
              <span className="font-bold">Not connected.</span>{' '}
              {apiMode && metaStatus?.configured
                ? 'Meta is configured on the server. Click Connect Instagram to link your account.'
                : 'Configure Meta credentials on the API server to connect your Instagram account.'}
            </span>
          </div>
          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-amber-700 shadow-soft dark:bg-white/[0.06] dark:text-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            {apiMode && metaStatus?.configured ? 'Ready to connect' : 'Not connected'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Profile card */}
        <section className="card overflow-hidden" aria-label="Instagram profile">
          <div className="relative h-[104px] w-full" style={{ backgroundImage: `linear-gradient(125deg, ${colorA} 0%, ${colorB} 100%)` }}>
            <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-white/15" aria-hidden="true" />
            <div className="absolute right-16 top-6 h-16 w-16 rounded-full border border-white/25" aria-hidden="true" />
            <span
              className={cn(
                'absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm',
                isLive ? 'bg-emerald-600/80' : 'bg-black/25',
              )}
            >
              <InstagramGlyph className="h-3 w-3" aria-hidden="true" />
              {isDemoData ? 'Demo preview' : isLive ? 'Live' : 'Not linked'}
            </span>
          </div>
          <div className="px-5 pb-5">
            <div className="relative -mt-9 flex items-end justify-between gap-3">
              <div className="w-fit rounded-full ring-4 ring-surface">
                {!isDemoData && igProfile?.profilePictureUrl ? (
                  <img
                    src={igProfile.profilePictureUrl}
                    alt={displayName}
                    className="h-16 w-16 rounded-full object-cover"
                  />
                ) : (
                  <BusinessAvatar business={activeBusiness} size="xl" className="!rounded-full" />
                )}
              </div>
              <Button size="sm" variant={isLive ? 'secondary' : 'primary'} onClick={() => void handleConnectMeta()} loading={metaBusy} disabled={isDemoData}>
                {!metaBusy && <InstagramGlyph className="h-3.5 w-3.5" aria-hidden="true" />}
                {metaBusy ? 'Connecting…' : isDemoData ? 'Demo' : isLive ? 'Reconnect' : 'Connect'}
              </Button>
            </div>

            <h2 className="mt-3 break-words text-lg font-extrabold leading-tight tracking-tight text-ink">
              {profileLoading ? 'Loading…' : displayName}
            </h2>
            <p className="mt-0.5 text-[13px] font-semibold text-brand-600 dark:text-brand-300">
              @{displayUsername}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeBusiness.category && (
                <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px] font-semibold text-muted">{activeBusiness.category}</span>
              )}
              {activeBusiness.location && (
                <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px] font-semibold text-muted">{activeBusiness.location}</span>
              )}
            </div>
            {displayBio && <p className="mt-3 text-[13px] leading-relaxed text-muted">{displayBio}</p>}

            <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-surface2/50 py-3 text-center">
              <div>
                <div className="text-[17px] font-extrabold leading-none tracking-tight text-ink">{formatCompact(followersCount)}</div>
                <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Followers</div>
              </div>
              <div>
                <div className="text-[17px] font-extrabold leading-none tracking-tight text-ink">{formatNumber(followsCount)}</div>
                <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Following</div>
              </div>
              <div>
                <div className="text-[17px] font-extrabold leading-none tracking-tight text-ink">{formatNumber(mediaCount)}</div>
                <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Posts</div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Connection status</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <span
                    className={cn('h-1.5 w-1.5 rounded-full', isLive ? 'bg-emerald-500' : 'bg-amber-500')}
                    aria-hidden="true"
                  />
                  {isDemoData
                    ? 'Demo data · Sample profile'
                    : isLive
                      ? igProfile?.username
                        ? `Connected · @${igProfile.username}`
                        : 'Connected to Instagram'
                      : metaStatus?.connected
                        ? 'Meta connected · No IG linked'
                        : 'Not linked to Instagram'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Engagement overview */}
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Engagement overview">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Engagement overview</h2>
              <p className="mt-1 text-[13px] text-muted">
                {isDemoData ? 'Sample weekly response metrics.' : 'Weekly Instagram insights from your connected account.'}
              </p>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold',
                isDemoData || igInsights?.available
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-surface2 text-muted',
              )}
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {isDemoData
                ? `+${demoProfile.followerGrowth.toFixed(1)}% follower growth`
                : igInsights?.available
                  ? `${formatNumber(igInsights.accountsEngaged)} accounts engaged`
                  : isLive
                    ? 'Insights pending'
                    : 'Not connected'}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {tiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <div key={tile.label} className="rounded-2xl border border-line bg-surface2/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-muted">{tile.label}</span>
                    <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', tile.iconClass)}>
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-2 text-[24px] font-extrabold leading-none tracking-[-0.035em] text-ink">{tile.value}</div>
                  <div className="mt-2 text-[11px] leading-snug text-muted">{tile.helper}</div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 rounded-2xl border border-line bg-surface2/30 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink">{isDemoData ? 'Daily engagement rate' : 'Daily reach (last 7 days)'}</span>
              <span className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
                {isDemoData ? 'Sample data' : igInsights?.available ? 'Meta API' : isLive ? 'Reconnect for insights' : 'Offline'}
              </span>
            </div>
            {isDemoData && demoProfile.history.some((day) => day.engagement > 0) ? (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={demoProfile.history} margin={{ top: 10, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="rgba(128,128,155,0.18)" strokeDasharray="3 4" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} dy={6} />
                    <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} tickFormatter={(value) => `${value}%`} />
                    <Tooltip cursor={{ fill: 'rgba(109,74,255,0.06)' }} content={<ChartTip suffix="%" />} />
                    <Bar dataKey="engagement" fill="#6d4aff" radius={[7, 7, 0, 0]} maxBarSize={34} isAnimationActive animationDuration={600} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : !isDemoData && igInsights?.available && igInsights.daily.length > 0 ? (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={igInsights.daily} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="rgba(128,128,155,0.18)" strokeDasharray="3 4" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} dy={6} />
                    <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} />
                    <Tooltip cursor={{ fill: 'rgba(109,74,255,0.06)' }} content={<ChartTip suffix="" />} />
                    <Bar dataKey="reach" fill="#6d4aff" radius={[7, 7, 0, 0]} maxBarSize={34} isAnimationActive animationDuration={600} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[220px] flex-col items-center justify-center gap-2 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  <InstagramGlyph className="h-5 w-5" />
                </span>
                <p className="text-sm font-bold text-ink">No insights loaded yet</p>
                <p className="max-w-xs text-xs leading-relaxed text-muted">
                  {igInsights?.message ?? (isLive
                    ? 'Click Reconnect Instagram to grant instagram_manage_insights and load daily reach.'
                    : 'Connect your Instagram Business account to view live profile stats and insights.')}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Recent posts */}
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Recent posts">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Recent posts</h2>
              <p className="mt-1 text-[13px] text-muted">
                {showRealMedia ? `Live media from @${displayUsername}.` : `Published content from ${activeBusiness.name}.`}
              </p>
            </div>
            <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[10.5px] font-bold text-muted">
              {showRealMedia ? igMedia.length : published.length}
            </span>
          </div>

          {showRealMedia ? (
            <div className="grid grid-cols-3 gap-2">
              {igMedia.slice(0, 9).map((item) => {
                const img = item.mediaType === 'VIDEO' ? (item.thumbnailUrl ?? item.mediaUrl) : (item.mediaUrl ?? item.thumbnailUrl);
                return (
                  <a
                    key={item.id}
                    href={item.permalink ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="group relative aspect-square overflow-hidden rounded-xl bg-surface2 ring-1 ring-black/[0.05] transition hover:shadow-lift"
                    title={item.caption || 'Open on Instagram'}
                  >
                    {img ? (
                      <img src={img} alt={item.caption || 'Instagram post'} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted">
                        <ImageIcon className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                    <span className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/15 to-transparent p-2 text-left opacity-0 transition group-hover:opacity-100">
                      <span className="flex items-center gap-2 text-[10.5px] font-bold text-white">
                        <span className="inline-flex items-center gap-1"><Heart className="h-3 w-3" />{item.likeCount}</span>
                        <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" />{item.commentsCount}</span>
                      </span>
                    </span>
                  </a>
                );
              })}
            </div>
          ) : published.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title="No published posts yet"
              description={isLive ? 'Posts published on Instagram or from Luma will appear here.' : 'Published posts and Reels will appear here.'}
              className="py-8"
              action={<Button size="sm" onClick={() => navigate('/post-creator')}>Create a post</Button>}
            />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {published.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.type === 'post' ? `/post-creator?id=${item.id}` : `/reel-creator?id=${item.id}`)}
                  className="group relative aspect-square overflow-hidden rounded-xl bg-surface2 ring-1 ring-black/[0.05] transition hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
                  aria-label={`Open ${item.title}`}
                  title={`Open ${item.title}`}
                >
                  {item.type === 'post' ? (
                    <PostCreative design={{ ...item.design, format: '1:1' }} business={activeBusiness} mini />
                  ) : (
                    <ReelCover reel={item} />
                  )}
                  <span className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/10 to-transparent p-2 text-left opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    <span className="line-clamp-2 text-[10.5px] font-bold leading-tight text-white">{item.title}</span>
                    <span className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/75">
                      {item.type === 'post' ? <ImageIcon className="h-2.5 w-2.5" aria-hidden="true" /> : <Film className="h-2.5 w-2.5" aria-hidden="true" />}
                      {item.type === 'post' ? 'Post' : 'Reel'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Publishing history */}
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Publishing history">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Publishing history</h2>
              <p className="mt-1 text-[13px] text-muted">
                {showRealMedia
                  ? `Recent posts directly from @${displayUsername}.`
                  : isDemoData
                    ? 'Posts and Reels marked as published (simulated metrics).'
                    : 'Posts and Reels published from Luma.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface2 px-2.5 py-1 text-[10.5px] font-bold text-muted">
              <CalendarDays className="h-3 w-3" aria-hidden="true" />All time
            </span>
          </div>

          {showRealMedia ? (
            <div className="scroll-thin relative overflow-x-auto">
              <table className="w-full min-w-[540px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                    <th className="pb-2 pr-3 font-bold">Post</th>
                    <th className="pb-2 pr-3 font-bold">Published</th>
                    <th className="pb-2 pr-3 text-right font-bold">Likes</th>
                    <th className="pb-2 pr-3 text-right font-bold">Comments</th>
                    <th className="pb-2 text-right font-bold"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {igMedia.map((item) => {
                    const img = item.mediaType === 'VIDEO' ? (item.thumbnailUrl ?? item.mediaUrl) : (item.mediaUrl ?? item.thumbnailUrl);
                    return (
                      <tr key={item.id} className="group border-t border-line">
                        <td className="border-t border-line py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface2 ring-1 ring-black/[0.05]">
                              {img ? (
                                <img src={img} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-muted"><ImageIcon className="h-4 w-4" /></div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="max-w-[240px] truncate text-[13px] font-bold text-ink">
                                {item.caption || 'Instagram post'}
                              </div>
                              <div className="mt-0.5 text-[11px] uppercase tracking-[0.06em] text-muted">{item.mediaType}</div>
                            </div>
                          </div>
                        </td>
                        <td className="border-t border-line py-3 pr-3 align-middle text-xs text-muted">
                          {item.timestamp ? (
                            <>
                              <div className="font-semibold text-ink/80">{formatDate(item.timestamp)}</div>
                              <div className="mt-0.5 text-[11px]">{formatDateTime(item.timestamp).split(' · ')[1]}</div>
                            </>
                          ) : '—'}
                        </td>
                        <td className="border-t border-line py-3 pr-3 text-right align-middle text-[13px] font-semibold text-ink">{formatNumber(item.likeCount)}</td>
                        <td className="border-t border-line py-3 pr-3 text-right align-middle text-[13px] font-semibold text-ink">{formatNumber(item.commentsCount)}</td>
                        <td className="border-t border-line py-3 text-right align-middle">
                          {item.permalink && (
                            <a
                              href={item.permalink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink"
                              aria-label="Open on Instagram"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : published.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No publishing history yet"
              description={isLive ? 'Once you publish on Instagram, your posts and engagement counts will appear here.' : 'When you publish a post or Reel, it will appear here.'}
              className="py-8"
            />
          ) : (
            <div className="scroll-thin relative overflow-x-auto">
              <table className="w-full min-w-[540px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                    <th className="pb-2 pr-3 font-bold">Content</th>
                    <th className="pb-2 pr-3 font-bold">Published</th>
                    <th className="pb-2 pr-3 text-right font-bold">Reach</th>
                    <th className="pb-2 pr-3 text-right font-bold">Engagement</th>
                    <th className="pb-2 text-right font-bold"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {published.map((item) => {
                    const metrics = isDemoData ? simulatedMetrics(item, demoProfile) : null;
                    return (
                      <tr key={item.id} className="group border-t border-line">
                        <td className="border-t border-line py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface2 ring-1 ring-black/[0.05]">
                              {item.type === 'post' ? (
                                <PostCreative design={{ ...item.design, format: '1:1' }} business={activeBusiness} mini />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center" style={{ background: item.coverGradient }}>
                                  <Film className="h-4 w-4 text-white/90" aria-hidden="true" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => navigate(item.type === 'post' ? `/post-creator?id=${item.id}` : `/reel-creator?id=${item.id}`)}
                                className="block max-w-[200px] truncate text-left text-[13px] font-bold text-ink transition hover:text-brand-700 dark:hover:text-brand-200"
                              >
                                {item.title}
                              </button>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                                {item.type === 'post' ? <ImageIcon className="h-3 w-3" aria-hidden="true" /> : <Film className="h-3 w-3" aria-hidden="true" />}
                                {item.type === 'post' ? 'Post' : 'Reel'} · {item.category}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="border-t border-line py-3 pr-3 align-middle text-xs text-muted">
                          <div className="font-semibold text-ink/80">{formatDate(item.publishedAt ?? item.updatedAt)}</div>
                          <div className="mt-0.5 text-[11px]">{formatDateTime(item.publishedAt ?? item.updatedAt).split(' · ')[1]}</div>
                        </td>
                        <td className="border-t border-line py-3 pr-3 text-right align-middle text-[13px] font-semibold text-ink">
                          {metrics ? formatCompact(metrics.reach) : '—'}
                        </td>
                        <td className="border-t border-line py-3 pr-3 text-right align-middle">
                          {metrics ? (
                            <>
                              <div className="text-[13px] font-semibold text-ink">{metrics.rate.toFixed(1)}%</div>
                              <div className="mt-0.5 text-[11px] text-muted">{formatNumber(metrics.engagements)} actions</div>
                            </>
                          ) : (
                            <span className="text-[13px] font-semibold text-muted">—</span>
                          )}
                        </td>
                        <td className="border-t border-line py-3 text-right align-middle">
                          <button
                            type="button"
                            onClick={() => navigate(item.type === 'post' ? `/post-creator?id=${item.id}` : `/reel-creator?id=${item.id}`)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink"
                            aria-label={`Open ${item.title}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
