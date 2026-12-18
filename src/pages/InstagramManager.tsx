import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  CalendarDays,
  Camera,
  Eye,
  Film,
  Image as ImageIcon,
  Info,
  MousePointerClick,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import instagramSeed from '@/data/instagram.json';
import { getMetaConnectUrl, getMetaStatus } from '@/services/metaApi';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';
import { PostCreative } from '@/components/creative/PostCreative';
import { ReelCover } from '@/components/creative/ReelCover';
import { cn, formatCompact, formatDate, formatDateTime, formatNumber, instagramHandle, safeColor } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { ContentItem, InstagramProfile } from '@/types';

const profiles = (instagramSeed as unknown as { profiles: InstagramProfile[] }).profiles;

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

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-lift">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="mt-1 text-sm font-bold text-ink">Engagement rate: {Number(payload[0].value).toFixed(1)}%</div>
    </div>
  );
}

function fallbackProfile(businessId: string, username: string, bio: string, postCount: number): InstagramProfile {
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

export function InstagramManager() {
  const navigate = useNavigate();
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const authMode = useAppStore((state) => state.authMode);
  const toast = useAppStore((state) => state.toast);
  const [connectOpen, setConnectOpen] = useState(false);
  const [metaBusy, setMetaBusy] = useState(false);
  const [metaStatus, setMetaStatus] = useState<{ configured: boolean; connected: boolean } | null>(null);
  const apiMode = authMode === 'api';

  useEffect(() => {
    if (!apiMode) return;
    let cancelled = false;
    getMetaStatus()
      .then((status) => {
        if (!cancelled) setMetaStatus({ configured: status.configured, connected: status.connected });
      })
      .catch(() => {
        if (!cancelled) setMetaStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  const handleConnectMeta = async () => {
    if (!apiMode) {
      setConnectOpen(true);
      return;
    }
    setMetaBusy(true);
    try {
      const status = await getMetaStatus();
      setMetaStatus({ configured: status.configured, connected: status.connected });
      if (!status.configured) {
        toast('Meta is not configured on the API server.', 'info');
        return;
      }
      const url = await getMetaConnectUrl();
      window.location.href = url;
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not connect to Meta.', 'error');
    } finally {
      setMetaBusy(false);
    }
  };

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];
  if (!activeBusiness) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Reset the demo workspace in Settings.</div>;
  }

  const published = ([...posts, ...reels] as ContentItem[])
    .filter((item) => item.businessId === activeBusiness.id && item.status === 'published')
    .sort((a, b) => new Date(b.publishedAt ?? b.updatedAt).getTime() - new Date(a.publishedAt ?? a.updatedAt).getTime());

  const profile =
    profiles.find((item) => item.businessId === activeBusiness.id) ??
    fallbackProfile(activeBusiness.id, instagramHandle(activeBusiness.instagram) || 'yourbrand', activeBusiness.description, published.length);

  const colorA = safeColor(activeBusiness.brandColors[0] ?? '#6d4aff', '#6d4aff');
  const colorB = safeColor(activeBusiness.brandColors[1] ?? '#b9a5ff', '#b9a5ff');

  const tiles = [
    { label: 'Engagement rate', value: `${profile.engagementRate.toFixed(1)}%`, helper: 'Average per post · last 7 days', icon: TrendingUp, iconClass: 'bg-brand-500/10 text-brand-600 dark:text-brand-300' },
    { label: 'Reach', value: formatCompact(profile.reach), helper: 'Accounts reached this week', icon: Users, iconClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-300' },
    { label: 'Profile visits', value: formatNumber(profile.profileVisits), helper: 'People who opened your profile', icon: Eye, iconClass: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300' },
    { label: 'Website clicks', value: formatNumber(profile.websiteClicks), helper: 'Taps on your link in bio', icon: MousePointerClick, iconClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Channel insights"
        icon={Camera}
        title="Instagram Manager"
        description={`A preview of how ${activeBusiness.name} shows up on Instagram. This screen uses sample data and does not connect to a real account.`}
        actions={
          <Button variant="secondary" onClick={() => void handleConnectMeta()} disabled={metaBusy}>
            <InstagramGlyph className="h-4 w-4" aria-hidden="true" />
            Connect Instagram
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-4 py-3.5 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <span>
            <span className="font-bold">Preview mode.</span> This profile uses sample data. Real Instagram login and publishing are not connected in this demo.
          </span>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-amber-700 shadow-soft dark:bg-white/[0.06] dark:text-amber-200">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />Not connected
        </span>
      </div>

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Profile preview */}
        <section className="card overflow-hidden" aria-label="Instagram profile preview">
          <div className="relative h-[104px] w-full" style={{ backgroundImage: `linear-gradient(125deg, ${colorA} 0%, ${colorB} 100%)` }}>
            <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-white/15" aria-hidden="true" />
            <div className="absolute right-16 top-6 h-16 w-16 rounded-full border border-white/25" aria-hidden="true" />
            <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm">
              <InstagramGlyph className="h-3 w-3" aria-hidden="true" />Demo preview
            </span>
          </div>
          <div className="px-5 pb-5">
            <div className="-mt-9 flex items-end justify-between gap-3">
              <div className="w-fit rounded-full ring-4 ring-surface">
                <BusinessAvatar business={activeBusiness} size="xl" className="!rounded-full" />
              </div>
              <Button size="sm" onClick={() => void handleConnectMeta()} disabled={metaBusy}>
                <InstagramGlyph className="h-3.5 w-3.5" aria-hidden="true" />Connect
              </Button>
            </div>

            <h2 className="mt-3 break-words text-lg font-extrabold leading-tight tracking-tight text-ink">{activeBusiness.name}</h2>
            <p className="mt-0.5 text-[13px] font-semibold text-brand-600 dark:text-brand-300">@{profile.username}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px] font-semibold text-muted">{activeBusiness.category}</span>
              <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px] font-semibold text-muted">{activeBusiness.location}</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-muted">{profile.bio}</p>

            <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-surface2/50 py-3 text-center">
              <div>
                <div className="text-[17px] font-extrabold leading-none tracking-tight text-ink">{formatCompact(profile.followers)}</div>
                <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Followers</div>
              </div>
              <div>
                <div className="text-[17px] font-extrabold leading-none tracking-tight text-ink">{formatNumber(profile.following)}</div>
                <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Following</div>
              </div>
              <div>
                <div className="text-[17px] font-extrabold leading-none tracking-tight text-ink">{formatNumber(profile.postsCount)}</div>
                <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Posts</div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Connection status</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  Demo account · Not linked to Instagram
                </div>
              </div>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              Real account linking (Instagram OAuth) and the Instagram API will be added in a future version.
            </p>
          </div>
        </section>

        {/* Engagement overview */}
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Engagement overview">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Engagement overview</h2>
              <p className="mt-1 text-[13px] text-muted">How your audience responded over the last 7 days.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              +{profile.followerGrowth.toFixed(1)}% follower growth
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
              <span className="text-xs font-bold text-ink">Daily engagement rate</span>
              <span className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Sample data</span>
            </div>
            {profile.history.some((day) => day.engagement > 0) ? (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={profile.history} margin={{ top: 10, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="rgba(128,128,155,0.18)" strokeDasharray="3 4" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} dy={6} />
                    <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.55 }} tickFormatter={(value) => `${value}%`} />
                    <Tooltip cursor={{ fill: 'rgba(109,74,255,0.06)' }} content={<ChartTip />} />
                    <Bar dataKey="engagement" fill="#6d4aff" radius={[7, 7, 0, 0]} maxBarSize={34} isAnimationActive animationDuration={600} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[220px] flex-col items-center justify-center gap-2 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300"><InstagramGlyph className="h-5 w-5" /></span>
                <p className="text-sm font-bold text-ink">No insights yet for this profile</p>
                <p className="max-w-xs text-xs leading-relaxed text-muted">Once this business has sample Instagram data, its weekly engagement chart will appear here.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Recent posts */}
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Recent posts">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Recent posts</h2>
              <p className="mt-1 text-[13px] text-muted">Published content from {activeBusiness.name}.</p>
            </div>
            <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[10.5px] font-bold text-muted">{published.length}</span>
          </div>

          {published.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title="No published posts yet"
              description="Published posts and Reels will show here as a preview of your Instagram grid."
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
          {published.length > 0 && (
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">Select a tile to open it in the studio. All content is stored locally in this browser.</p>
          )}
        </section>

        {/* Publishing history */}
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Publishing history">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Publishing history</h2>
              <p className="mt-1 text-[13px] text-muted">Posts and Reels marked as published in this demo. Metrics are simulated.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface2 px-2.5 py-1 text-[10.5px] font-bold text-muted">
              <CalendarDays className="h-3 w-3" aria-hidden="true" />All time
            </span>
          </div>

          {published.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No publishing history yet"
              description="When you mark a post or Reel as published, it will appear here with sample performance numbers."
              className="py-8"
            />
          ) : (
            <div className="scroll-thin overflow-x-auto">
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
                    const metrics = simulatedMetrics(item, profile);
                    return (
                      <tr key={item.id} className="group border-t border-line">
                        <td className="border-t border-line py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface2 ring-1 ring-black/[0.05]">
                              {item.type === 'post' ? (
                                <PostCreative design={{ ...item.design, format: '1:1' }} business={activeBusiness} mini />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center" style={{ background: item.coverGradient }}><Film className="h-4 w-4 text-white/90" aria-hidden="true" /></div>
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
                        <td className="border-t border-line py-3 pr-3 text-right align-middle text-[13px] font-semibold text-ink">{formatCompact(metrics.reach)}</td>
                        <td className="border-t border-line py-3 pr-3 text-right align-middle">
                          <div className="text-[13px] font-semibold text-ink">{metrics.rate.toFixed(1)}%</div>
                          <div className="mt-0.5 text-[11px] text-muted">{formatNumber(metrics.engagements)} actions</div>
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

      <Modal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        title="Connect Instagram"
        description="Real Instagram integration is not available in this demo."
        size="md"
        footer={<Button onClick={() => setConnectOpen(false)}>Got it</Button>}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/80 p-4 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>No account will be connected now. The button is here to show where the real connection will live.</span>
          </div>
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">What the full version will do</h3>
            <ul className="mt-3 space-y-2.5">
              {[
                'Open Instagram’s secure login (OAuth) so you can approve access.',
                'Publish scheduled posts and Reels through the Instagram Graph API.',
                'Pull real reach, engagement and follower insights into this dashboard.',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-300"><InstagramGlyph className="h-2.5 w-2.5" /></span>
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            {activeBusiness.name} stays in preview mode for now. You can still plan posts, design content and simulate publishing in Luma.
          </p>
        </div>
      </Modal>
    </div>
  );
}
