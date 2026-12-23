import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  Copy,
  Eye,
  Film,
  FolderOpen,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScheduleModal } from '@/components/ui/ScheduleModal';
import { Select } from '@/components/ui/Select';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';
import { InstagramPreviewCard } from '@/components/creative/InstagramPreviewCard';
import { PostCreative } from '@/components/creative/PostCreative';
import { ReelCover } from '@/components/creative/ReelCover';
import { ReelPlayer } from '@/components/creative/ReelPlayer';
import { useClickOutside } from '@/hooks/useClickOutside';
import { renderPostDesignToJpeg } from '@/lib/renderPostImage';
import { renderReelScene } from '@/lib/renderReelScene';
import { cn, errorMessage, formatDateShort, formatDateTime } from '@/lib/utils';
import { publishPostToInstagram, publishReelToInstagram } from '@/services/metaApi';
import { exportReelMp4 } from '@/services/reelExportApi';
import { useAppStore } from '@/store/useAppStore';
import type { Business, ContentItem } from '@/types';

type TabId = 'all' | 'posts' | 'reels' | 'drafts' | 'scheduled' | 'published';
type ViewMode = 'grid' | 'list';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'posts', label: 'Posts' },
  { id: 'reels', label: 'Reels' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'published', label: 'Published' },
];

function thumbFor(item: ContentItem, business: Business) {
  if (item.type === 'post') {
    return (
      <div className="h-full w-full">
        <PostCreative design={{ ...item.design, format: '1:1', overlayTitle: item.design.overlayTitle || item.headline }} business={business} mini />
      </div>
    );
  }
  return <ReelCover reel={item} showBadges={false} />;
}

function MetaLine({ item, business }: { item: ContentItem; business: Business }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
      <BusinessAvatar business={business} size="xs" className="!h-4 !w-4 !rounded-md !text-[7px]" />
      <span className="truncate font-medium text-ink/75">{business.name}</span>
      <span className="text-muted/40">·</span>
      <span className="truncate">{item.category}</span>
    </div>
  );
}

interface ActionsProps {
  item: ContentItem;
  isRealMode: boolean;
  onPublish: () => void;
  onDraft: () => void;
  onSchedule: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

function ItemActions({ item, isRealMode, onPublish, onDraft, onSchedule, onDuplicate, onDelete }: ActionsProps) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false));
  const run = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25"
        aria-label={`More actions for ${item.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-56 rounded-2xl border border-line bg-surface p-1.5 shadow-lift" role="menu">
          {item.status !== 'published' && (
            <button type="button" role="menuitem" onClick={() => run(onPublish)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-semibold text-ink transition hover:bg-ink/[0.045]">
              <Rocket className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {isRealMode ? 'Publish to Instagram' : 'Mark as published'}
            </button>
          )}
          {item.status !== 'published' && (
            <button type="button" role="menuitem" onClick={() => run(onSchedule)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-semibold text-ink transition hover:bg-ink/[0.045]">
              <CalendarClock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              {item.status === 'scheduled' ? 'Reschedule' : 'Schedule'}
            </button>
          )}
          {item.status !== 'draft' && (
            <button type="button" role="menuitem" onClick={() => run(onDraft)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-semibold text-ink transition hover:bg-ink/[0.045]">
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />Move to draft
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => run(onDuplicate)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-semibold text-ink transition hover:bg-ink/[0.045]">
            <Copy className="h-3.5 w-3.5 text-muted" aria-hidden="true" />Duplicate
          </button>
          <div className="my-1 h-px bg-line" />
          <button type="button" role="menuitem" onClick={() => run(onDelete)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function Library() {
  const navigate = useNavigate();
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const deletePost = useAppStore((state) => state.deletePost);
  const deleteReel = useAppStore((state) => state.deleteReel);
  const duplicatePost = useAppStore((state) => state.duplicatePost);
  const duplicateReel = useAppStore((state) => state.duplicateReel);
  const setPostStatus = useAppStore((state) => state.setPostStatus);
  const setReelStatus = useAppStore((state) => state.setReelStatus);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const toast = useAppStore((state) => state.toast);

  const isRealMode = authMode === 'api' && dataMode === 'real';

  const [tab, setTab] = useState<TabId>('all');
  const [businessFilter, setBusinessFilter] = useState<string>(activeBusinessId || 'all');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewMode>('grid');
  const [preview, setPreview] = useState<ContentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContentItem | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<ContentItem | null>(null);
  const [publishTarget, setPublishTarget] = useState<ContentItem | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Follow top-bar active business switch automatically unless user explicitly chose "All businesses".
  useEffect(() => {
    if (businessFilter !== 'all' && activeBusinessId) {
      setBusinessFilter(activeBusinessId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBusinessId]);

  const fallbackBusiness = businesses[0];
  if (!fallbackBusiness) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }
  const businessFor = (item: ContentItem): Business => businesses.find((business) => business.id === item.businessId) ?? fallbackBusiness;

  const allItems: ContentItem[] = [...posts, ...reels].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const byBusiness = businessFilter === 'all' ? allItems : allItems.filter((item) => item.businessId === businessFilter);
  const categories = Array.from(new Set(byBusiness.map((item) => item.category))).sort();
  const search = query.trim().toLowerCase();

  const scoped = byBusiness.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!search) return true;
    return `${item.title} ${item.category} ${item.caption} ${businessFor(item).name}`.toLowerCase().includes(search);
  });

  const matchesTab = (item: ContentItem, target: TabId) => {
    if (target === 'all') return true;
    if (target === 'posts') return item.type === 'post';
    if (target === 'reels') return item.type === 'reel';
    if (target === 'drafts') return item.status === 'draft';
    if (target === 'scheduled') return item.status === 'scheduled';
    return item.status === 'published';
  };

  const counts: Record<TabId, number> = {
    all: scoped.length,
    posts: scoped.filter((item) => matchesTab(item, 'posts')).length,
    reels: scoped.filter((item) => matchesTab(item, 'reels')).length,
    drafts: scoped.filter((item) => matchesTab(item, 'drafts')).length,
    scheduled: scoped.filter((item) => matchesTab(item, 'scheduled')).length,
    published: scoped.filter((item) => matchesTab(item, 'published')).length,
  };
  const filtered = scoped.filter((item) => matchesTab(item, tab));
  const hasFilters = tab !== 'all' || category !== 'all' || query.trim().length > 0 || businessFilter !== (activeBusinessId || 'all');
  const clearFilters = () => {
    setTab('all');
    setCategory('all');
    setQuery('');
    setBusinessFilter(activeBusinessId || 'all');
  };

  const editItem = (item: ContentItem) => navigate(item.type === 'post' ? `/post-creator?id=${item.id}` : `/reel-creator?id=${item.id}`);

  const confirmPublish = async () => {
    if (!publishTarget) return;
    const target = publishTarget;
    if (isRealMode) {
      setPublishing(true);
      try {
        const business = businessFor(target);
        const fullCaption = target.hashtags.length > 0 ? `${target.caption}\n\n${target.hashtags.join(' ')}` : target.caption;
        if (target.type === 'post') {
          let imageToPublish: string;
          try {
            imageToPublish = await renderPostDesignToJpeg(target.design, business);
          } catch {
            if (target.design.uploadImage?.trim()) {
              imageToPublish = target.design.uploadImage.trim();
            } else {
              throw new Error('Could not render post design to an image.');
            }
          }
          await publishPostToInstagram(business.id, fullCaption, imageToPublish);
          setPostStatus(target.id, 'published');
          toast('Post published live to Instagram!', 'success');
        } else {
          if (target.scenes.length === 0) {
            throw new Error('Add at least one scene before publishing this Reel.');
          }
          const imageMedia = target.media.filter((item) => item.kind === 'image' && item.src);
          const renderedScenes = await Promise.all(
            target.scenes.map(async (scene, index) => {
              const rawImg = imageMedia.length > 0 ? imageMedia[index % imageMedia.length].src : null;
              const rendered = await renderReelScene(scene, index, target.scenes.length, { coverGradient: target.coverGradient }, business, rawImg);
              return {
                label: scene.label || `Scene ${index + 1}`,
                duration: scene.duration,
                onScreenText: scene.onScreenText,
                voiceover: scene.voiceover,
                imageUrl: rendered.imageUrl,
                overlayUrl: rendered.overlayUrl,
                preRendered: rendered.preRendered,
              };
            }),
          );
          const exported = await exportReelMp4(renderedScenes, target.title.trim() || 'Luma Reel', target.duration);
          const videoUrl = exported.url.startsWith('http')
            ? exported.url
            : `${import.meta.env.VITE_API_URL ?? 'http://localhost:5066'}${exported.url}`;
          await publishReelToInstagram(business.id, fullCaption, videoUrl);
          setReelStatus(target.id, 'published');
          toast('Reel published live to Instagram!', 'success');
        }
        setPublishTarget(null);
        setPreview(null);
        navigate('/instagram');
      } catch (error) {
        toast(errorMessage(error) || 'Could not publish to Instagram.', 'error');
      } finally {
        setPublishing(false);
      }
      return;
    }

    const ok = target.type === 'post' ? setPostStatus(target.id, 'published') : setReelStatus(target.id, 'published');
    if (ok) toast(`${target.type === 'post' ? 'Post' : 'Reel'} marked as published (simulation).`, 'success');
    setPublishTarget(null);
  };

  const draftItem = (item: ContentItem) => {
    const ok = item.type === 'post' ? setPostStatus(item.id, 'draft') : setReelStatus(item.id, 'draft');
    if (ok) toast(`${item.type === 'post' ? 'Post' : 'Reel'} moved to drafts.`, 'success');
  };
  const duplicateItem = (item: ContentItem) => {
    if (item.type === 'post') duplicatePost(item.id);
    else duplicateReel(item.id);
  };
  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'post') deletePost(deleteTarget.id);
    else deleteReel(deleteTarget.id);
    setDeleteTarget(null);
  };
  const confirmSchedule = (iso: string) => {
    if (!scheduleTarget) return;
    const ok = scheduleTarget.type === 'post' ? setPostStatus(scheduleTarget.id, 'scheduled', iso) : setReelStatus(scheduleTarget.id, 'scheduled', iso);
    if (ok) {
      toast(`${scheduleTarget.type === 'post' ? 'Post' : 'Reel'} scheduled for ${formatDateTime(iso)}.`, 'success');
      setScheduleTarget(null);
    }
  };

  const timestampFor = (item: ContentItem): string => {
    if (item.status === 'scheduled' && item.scheduledAt) return `Scheduled for ${formatDateTime(item.scheduledAt)}`;
    if (item.status === 'published' && item.publishedAt) return `Published ${formatDateTime(item.publishedAt)}`;
    return `Last edited ${formatDateTime(item.updatedAt)}`;
  };

  return (
    <div>
      <PageHeader
        eyebrow="Content studio"
        icon={FolderOpen}
        title="Content Library"
        description="Every draft, scheduled post and published piece in one place. Search, preview, publish and keep your content moving."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/reel-creator')}><Film className="h-4 w-4" aria-hidden="true" />New Reel</Button>
            <Button onClick={() => navigate('/post-creator')}><Plus className="h-4 w-4" aria-hidden="true" />New post</Button>
          </>
        }
      />

      {/* Tabs */}
      <div className="scroll-thin -mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Content type and status">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25',
                active ? 'bg-ink text-canvas shadow-soft' : 'text-muted hover:bg-ink/[0.045] hover:text-ink',
              )}
            >
              {item.label}
              <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums', active ? 'bg-white/15 text-canvas' : 'bg-ink/[0.06] text-muted')}>{counts[item.id]}</span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your content…"
              aria-label="Search content"
              className="input h-10 pl-10 pr-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-ink/5 hover:text-ink" aria-label="Clear search">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={businessFilter} onChange={(event) => { setBusinessFilter(event.target.value); setCategory('all'); }} wrapperClassName="sm:w-48" className="h-10 py-0" aria-label="Filter by business">
            <option value="all">All businesses</option>
            {businesses.map((biz) => <option key={biz.id} value={biz.id}>{biz.name}</option>)}
          </Select>
          <Select value={category} onChange={(event) => setCategory(event.target.value)} wrapperClassName="sm:w-44" className="h-10 py-0" aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </Select>
          {hasFilters && (
            <button type="button" onClick={clearFilters} className="shrink-0 self-start rounded-lg px-2 py-2 text-xs font-bold text-brand-600 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300 dark:hover:bg-white/5 sm:self-auto">
              Clear filters
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
          <span className="text-xs font-medium text-muted">{filtered.length} {filtered.length === 1 ? 'item' : 'items'}</span>
          <div className="inline-flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="View mode">
            <button type="button" onClick={() => setView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'} title="Grid view" className={cn('flex h-8 w-8 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30', view === 'grid' ? 'bg-ink text-canvas shadow-soft' : 'text-muted hover:text-ink')}>
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'} title="List view" className={cn('flex h-8 w-8 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30', view === 'list' ? 'bg-ink text-canvas shadow-soft' : 'text-muted hover:text-ink')}>
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="mt-5">
        {filtered.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={FolderOpen}
              title={byBusiness.length === 0 ? 'No content for this business yet' : 'No content matches these filters'}
              description={byBusiness.length === 0 ? 'Create your first post or Reel with AI. Drafts, scheduled items and published content will collect here.' : 'Try another tab, business or category, or clear the search to see your content.'}
              action={
                byBusiness.length === 0 ? (
                  <>
                    <Button onClick={() => navigate('/post-creator')}><Sparkles className="h-4 w-4" aria-hidden="true" />Create a post</Button>
                    <Button variant="secondary" onClick={() => navigate('/reel-creator')}><Film className="h-4 w-4" aria-hidden="true" />Create a Reel</Button>
                  </>
                ) : (
                  <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                )
              }
            />
          </div>
        ) : view === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((item) => {
              const business = businessFor(item);
              return (
                <article key={item.id} className="card card-hover relative flex min-w-0 flex-col">
                  <div className="relative aspect-square w-full overflow-hidden rounded-t-2xl bg-surface2">
                    <button type="button" onClick={() => setPreview(item)} className="group block h-full w-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-500/40" aria-label={`Preview ${item.title}`}>
                      {thumbFor(item, business)}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/25 group-hover:opacity-100 group-focus-visible:bg-black/25 group-focus-visible:opacity-100">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-ink shadow-lift"><Eye className="h-3.5 w-3.5" aria-hidden="true" />Preview</span>
                      </span>
                    </button>
                    <div className="pointer-events-none absolute left-2.5 top-2.5 z-20 flex items-center gap-1.5">
                      <TypeBadge kind={item.type} className="bg-black/55 text-white backdrop-blur-sm" />
                      {item.type === 'reel' && (
                        <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">{item.duration}s</span>
                      )}
                    </div>
                    <div className="pointer-events-none absolute right-2.5 top-2.5 z-20 rounded-full bg-surface/95 p-0.5 shadow-soft backdrop-blur-sm">
                      <StatusBadge status={item.status} />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-3.5">
                    <button type="button" onClick={() => setPreview(item)} className="text-left focus-visible:outline-none">
                      <h3 className="line-clamp-1 text-[14px] font-bold text-ink transition hover:text-brand-700 dark:hover:text-brand-200">{item.title}</h3>
                    </button>
                    <div className="mt-1.5"><MetaLine item={item} business={business} /></div>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">{item.caption || item.topic}</p>

                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                      <span className="min-w-0 truncate text-[11px] font-medium text-muted">
                        {item.status === 'scheduled' && item.scheduledAt ? `Planned ${formatDateShort(item.scheduledAt)}` : formatDateShort(item.updatedAt)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.status !== 'published' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="!h-7 !px-2.5 !text-[11px]"
                            onClick={() => setPublishTarget(item)}
                            title={isRealMode ? 'Publish to Instagram' : 'Mark as published'}
                          >
                            <Rocket className="h-3 w-3" aria-hidden="true" />
                            Publish
                          </Button>
                        )}
                        <button type="button" onClick={() => setPreview(item)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25" aria-label={`Preview ${item.title}`} title="Preview"><Eye className="h-4 w-4" /></button>
                        <button type="button" onClick={() => editItem(item)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25" aria-label={`Edit ${item.title}`} title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                        <ItemActions item={item} isRealMode={isRealMode} onPublish={() => setPublishTarget(item)} onDraft={() => draftItem(item)} onSchedule={() => setScheduleTarget(item)} onDuplicate={() => duplicateItem(item)} onDelete={() => setDeleteTarget(item)} />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="card overflow-visible">
            {filtered.map((item) => {
              const business = businessFor(item);
              return (
                <div key={item.id} className="flex flex-wrap items-center gap-3 border-b border-line p-3.5 last:border-b-0 sm:flex-nowrap sm:gap-4 sm:px-5">
                  <button type="button" onClick={() => setPreview(item)} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-1 ring-black/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40" aria-label={`Preview ${item.title}`}>
                    {item.type === 'post' ? (
                      <PostCreative design={{ ...item.design, format: '1:1' }} business={business} mini />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center" style={{ background: item.coverGradient }}><Film className="h-5 w-5 text-white/90" aria-hidden="true" /></div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => setPreview(item)} className="block max-w-full text-left focus-visible:outline-none">
                      <h3 className="truncate text-[13.5px] font-bold text-ink transition hover:text-brand-700 dark:hover:text-brand-200">{item.title}</h3>
                    </button>
                    <div className="mt-1"><MetaLine item={item} business={business} /></div>
                    <p className="mt-1 hidden line-clamp-1 text-xs text-muted sm:block">{item.caption || item.topic}</p>
                  </div>

                  <div className="hidden w-[92px] shrink-0 items-center gap-1.5 lg:flex">
                    <TypeBadge kind={item.type} withLabel={false} />
                    <span className="text-xs font-semibold text-muted">{item.type === 'post' ? 'Post' : 'Reel'}</span>
                  </div>

                  <div className="hidden w-[100px] shrink-0 lg:block"><StatusBadge status={item.status} /></div>

                  <div className="hidden w-[94px] shrink-0 text-right text-xs font-medium text-muted xl:block">
                    {item.status === 'scheduled' && item.scheduledAt ? formatDateShort(item.scheduledAt) : formatDateShort(item.updatedAt)}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {item.status !== 'published' && (
                      <Button size="sm" variant="secondary" className="!h-8 !px-2.5 !text-xs" onClick={() => setPublishTarget(item)}>
                        <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                        Publish
                      </Button>
                    )}
                    <button type="button" onClick={() => setPreview(item)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink" aria-label={`Preview ${item.title}`} title="Preview"><Eye className="h-4 w-4" /></button>
                    <button type="button" onClick={() => editItem(item)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.06] hover:text-ink" aria-label={`Edit ${item.title}`} title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                    <ItemActions item={item} isRealMode={isRealMode} onPublish={() => setPublishTarget(item)} onDraft={() => draftItem(item)} onSchedule={() => setScheduleTarget(item)} onDuplicate={() => duplicateItem(item)} onDelete={() => setDeleteTarget(item)} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview modal */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? `Preview ${preview.type === 'post' ? 'post' : 'Reel'}` : 'Preview'}
        description={preview ? timestampFor(preview) : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreview(null)}>Close</Button>
            {preview && preview.status !== 'published' && (
              <Button variant="secondary" onClick={() => setPublishTarget(preview)}>
                <Rocket className="h-4 w-4" aria-hidden="true" />
                {isRealMode ? 'Publish to Instagram' : 'Mark as published'}
              </Button>
            )}
            {preview && (
              <Button onClick={() => { const target = preview; setPreview(null); editItem(target); }}>
                <Pencil className="h-4 w-4" aria-hidden="true" />Edit {preview.type === 'post' ? 'post' : 'Reel'}
              </Button>
            )}
          </>
        }
      >
        {preview && (
          <div className="mx-auto max-w-[420px]">
            {preview.type === 'post' ? (
              <InstagramPreviewCard business={businessFor(preview)} design={preview.design} caption={preview.caption} hashtags={preview.hashtags} timestampLabel={timestampFor(preview)} />
            ) : (
              <div className="space-y-4">
                <ReelPlayer reel={preview} business={businessFor(preview)} className="max-w-[280px]" />
                <div className="rounded-2xl border border-line bg-surface2/50 p-4">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Caption</div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{preview.caption}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {preview.hashtags.slice(0, 8).map((tag) => <span key={tag} className="rounded-full bg-brand-500/10 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:text-brand-200">{tag}</span>)}
                    {preview.hashtags.length > 8 && <span className="px-1 py-0.5 text-[11px] font-semibold text-muted">+{preview.hashtags.length - 8} more</span>}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ScheduleModal
        open={Boolean(scheduleTarget)}
        onClose={() => setScheduleTarget(null)}
        onConfirm={confirmSchedule}
        title={scheduleTarget?.status === 'scheduled' ? 'Reschedule content' : 'Schedule content'}
        description={
          isRealMode
            ? 'Pick a date and time. The schedule is saved to your account.'
            : 'Pick a date and time. The schedule is saved in this browser.'
        }
        initialDate={scheduleTarget?.scheduledAt ?? null}
        confirmLabel={scheduleTarget?.status === 'scheduled' ? 'Update schedule' : 'Schedule'}
      />

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onClose={() => !publishing && setPublishTarget(null)}
        onConfirm={() => void confirmPublish()}
        loading={publishing}
        tone="primary"
        title={
          isRealMode
            ? `Publish this ${publishTarget?.type === 'reel' ? 'Reel' : 'post'} to Instagram?`
            : `Mark this ${publishTarget?.type === 'reel' ? 'Reel' : 'post'} as published?`
        }
        description={
          isRealMode
            ? publishTarget?.type === 'reel'
              ? `"${publishTarget.title}" will be exported as a 1080×1920 MP4, uploaded to Cloudflare R2, and published live to Instagram Reels.`
              : `"${publishTarget?.title}" will be rendered, uploaded to Cloudflare R2, and published live to your connected Instagram Business account.`
            : `"${publishTarget?.title}" will be marked as published (simulation only). Nothing is sent to Instagram.`
        }
        confirmLabel={publishing ? 'Publishing…' : isRealMode ? 'Publish live' : 'Mark as published'}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Delete this ${deleteTarget?.type === 'reel' ? 'Reel' : 'post'}?`}
        description={
          deleteTarget
            ? `"${deleteTarget.title}" will be removed from ${isRealMode ? 'your account' : 'this browser'}.`
            : ''
        }
        confirmLabel="Delete"
      />
    </div>
  );
}
