import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  Film,
  HelpCircle,
  Image as ImageIcon,
  Info,
  LogOut,
  Menu,
  Search,
  Settings,
  Sparkles,
  Store,
  TrendingUp,
  UserRound,
  X,
} from 'lucide-react';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useClickOutside } from '@/hooks/useClickOutside';
import { ALL_NAV_ITEMS } from '@/lib/navigation';
import { cn, initials, relativeTime } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { AppNotification } from '@/types';

type Popover = 'business' | 'notifications' | 'profile' | null;
type SearchGroup = 'Pages' | 'Businesses' | 'Posts' | 'Reels';

interface SearchResult {
  id: string;
  group: SearchGroup;
  label: string;
  sub: string;
  icon: ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const NOTIFICATION_STYLES: Record<AppNotification['type'], { icon: ComponentType<{ className?: string }>; className: string }> = {
  ai: { icon: Sparkles, className: 'bg-brand-500/10 text-brand-600 dark:text-brand-300' },
  calendar: { icon: CalendarDays, className: 'bg-amber-500/12 text-amber-600 dark:text-amber-300' },
  performance: { icon: TrendingUp, className: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
  system: { icon: Info, className: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
};

const SEARCH_GROUPS: SearchGroup[] = ['Pages', 'Businesses', 'Posts', 'Reels'];

const HELP_LINKS = [
  { label: 'Create a post with AI', to: '/post-creator', icon: Sparkles },
  { label: 'Plan and preview a Reel', to: '/reel-creator', icon: Film },
  { label: 'Ask the AI Content Assistant', to: '/assistant', icon: HelpCircle },
  { label: 'Open the social media calendar', to: '/calendar', icon: CalendarDays },
];

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);

  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const setActiveBusiness = useAppStore((state) => state.setActiveBusiness);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const notifications = useAppStore((state) => state.notifications);
  const markNotificationRead = useAppStore((state) => state.markNotificationRead);
  const markAllNotificationsRead = useAppStore((state) => state.markAllNotificationsRead);
  const profile = useAppStore((state) => state.settings.profile);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const setDataMode = useAppStore((state) => state.setDataMode);
  const logout = useAppStore((state) => state.logout);
  const toast = useAppStore((state) => state.toast);

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];

  const [open, setOpen] = useState<Popover>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const popoverRef = useClickOutside<HTMLDivElement>(() => setOpen(null));
  const searchRef = useClickOutside<HTMLDivElement>(() => setSearchOpen(false));

  const unreadCount = notifications.filter((item) => !item.read).length;

  useEffect(() => {
    setOpen(null);
    setSearchOpen(false);
    setQuery('');
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setOpen(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const results = useMemo<SearchResult[]>(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];
    const list: SearchResult[] = [];

    for (const item of ALL_NAV_ITEMS) {
      if (`${item.label} ${item.keywords ?? ''}`.toLowerCase().includes(trimmed)) {
        list.push({
          id: `page-${item.to}`,
          group: 'Pages',
          label: item.label,
          sub: 'Go to page',
          icon: item.icon,
          onSelect: () => {
            navigate(item.to);
            setSearchOpen(false);
            setQuery('');
          },
        });
      }
    }

    for (const business of businesses) {
      if (`${business.name} ${business.category} ${business.location}`.toLowerCase().includes(trimmed)) {
        list.push({
          id: `biz-${business.id}`,
          group: 'Businesses',
          label: business.name,
          sub: `${business.category} · ${business.location}`,
          icon: Store,
          onSelect: () => {
            setActiveBusiness(business.id);
            toast(`Switched to ${business.name}.`, 'info');
            navigate('/business');
            setSearchOpen(false);
            setQuery('');
          },
        });
      }
    }

    for (const post of posts) {
      if (`${post.title} ${post.caption} ${post.category}`.toLowerCase().includes(trimmed)) {
        list.push({
          id: `post-${post.id}`,
          group: 'Posts',
          label: post.title,
          sub: `${post.category} · ${post.status}`,
          icon: ImageIcon,
          onSelect: () => {
            navigate(`/post-creator?id=${post.id}`);
            setSearchOpen(false);
            setQuery('');
          },
        });
      }
    }

    for (const reel of reels) {
      if (`${reel.title} ${reel.caption} ${reel.category}`.toLowerCase().includes(trimmed)) {
        list.push({
          id: `reel-${reel.id}`,
          group: 'Reels',
          label: reel.title,
          sub: `${reel.style} · ${reel.duration}s`,
          icon: Film,
          onSelect: () => {
            navigate(`/reel-creator?id=${reel.id}`);
            setSearchOpen(false);
            setQuery('');
          },
        });
      }
    }

    return list;
  }, [query, businesses, posts, reels, navigate, setActiveBusiness, toast]);

  const groupedResults = SEARCH_GROUPS.map((group) => ({
    group,
    items: results.filter((result) => result.group === group).slice(0, group === 'Pages' ? 4 : 4),
  })).filter((entry) => entry.items.length > 0);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && results.length > 0) {
      event.preventDefault();
      results[0].onSelect();
    }
    if (event.key === 'Escape') {
      setSearchOpen(false);
      inputRef.current?.blur();
    }
  };

  const handleNotificationClick = (item: AppNotification) => {
    markNotificationRead(item.id);
    setOpen(null);
    if (item.link) navigate(item.link);
  };

  const handleSignOut = () => {
    setOpen(null);
    logout();
    navigate('/login', { replace: true });
  };

  const closeHelp = () => setHelpOpen(false);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/55 backdrop-blur-2xl">
        <div className="flex h-[72px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <button type="button" onClick={onOpenMobile} className="icon-btn -ml-1.5 h-9 w-9 lg:hidden" aria-label="Open navigation">
            <Menu className="h-[19px] w-[19px]" />
          </button>

          {/* Search */}
          <div ref={searchRef} className="relative min-w-0 flex-1 sm:max-w-md lg:max-w-lg">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search…"
              aria-label="Search pages, businesses, posts and reels"
              className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-9 text-sm text-ink shadow-[0_1px_2px_rgba(20,18,40,0.03)] outline-none transition placeholder:text-muted/70 focus:border-brand-300 focus:ring-4 focus:ring-brand-500/10 sm:pr-16 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-ink/5 hover:text-ink"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-surface2 px-1.5 py-0.5 text-[10px] font-bold text-muted sm:block">
                Ctrl K
              </kbd>
            )}

            {searchOpen && query.trim() && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="scroll-thin absolute left-0 right-0 top-[calc(100%+10px)] z-50 max-h-[min(70vh,460px)] overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-lift"
              >
                {results.length === 0 ? (
                  <div className="px-4 py-7 text-center">
                    <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-ink/[0.05] text-muted">
                      <Search className="h-4 w-4" />
                    </div>
                    <p className="text-sm font-semibold text-ink">No matches for “{query.trim()}”</p>
                    <p className="mt-1 text-xs text-muted">Try “wreath”, “coffee”, “reel” or “calendar”.</p>
                  </div>
                ) : (
                  groupedResults.map((entry) => (
                    <div key={entry.group} className="mb-1 last:mb-0">
                      <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                        {entry.group}
                      </div>
                      {entry.items.map((result) => {
                        const Icon = result.icon;
                        return (
                          <button
                            key={result.id}
                            type="button"
                            onClick={result.onSelect}
                            className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-ink/[0.045] focus-visible:outline-none focus-visible:bg-brand-50"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300">
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-semibold text-ink">{result.label}</span>
                              <span className="block truncate text-[11px] capitalize text-muted">{result.sub}</span>
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted/60" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </motion.div>
            )}
          </div>

          <div ref={popoverRef} className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Business selector */}
            {dataMode === 'demo' && (
              <button
                type="button"
                onClick={() => {
                  if (authMode === 'api') setDataMode('real');
                  else navigate('/settings');
                }}
                title={authMode === 'api' ? 'Click to switch back to real data' : 'Viewing sample demo data'}
                className="hidden h-8 items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25 sm:inline-flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                Demo data
              </button>
            )}

            {activeBusiness && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpen(open === 'business' ? null : 'business')}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-transparent px-1.5 transition hover:border-line hover:bg-surface sm:h-10 sm:px-2"
                  aria-haspopup="menu"
                  aria-expanded={open === 'business'}
                  aria-label="Switch business"
                >
                  <BusinessAvatar business={activeBusiness} size="xs" />
                  <span className="hidden max-w-[150px] truncate text-[13px] font-semibold text-ink lg:block">
                    {activeBusiness.name}
                  </span>
                  <ChevronDown className={cn('h-3.5 w-3.5 text-muted transition-transform', open === 'business' && 'rotate-180')} />
                </button>

                {open === 'business' && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift"
                    role="menu"
                  >
                    <div className="px-3 pb-1.5 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                      Switch business
                    </div>
                    {businesses.map((business) => (
                      <button
                        key={business.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          if (business.id !== activeBusinessId) {
                            setActiveBusiness(business.id);
                            toast(`Switched to ${business.name}.`, 'info');
                          }
                          setOpen(null);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-ink/[0.045]"
                      >
                        <BusinessAvatar business={business} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-ink">{business.name}</span>
                          <span className="block truncate text-[11px] text-muted">{business.category}</span>
                        </span>
                        {business.id === activeBusinessId && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" />}
                      </button>
                    ))}
                    <div className="my-1 h-px bg-line" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpen(null);
                        navigate('/business');
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-ink/[0.045]"
                    >
                      Manage businesses
                      <ArrowRight className="h-3.5 w-3.5 text-muted" />
                    </button>
                  </motion.div>
                )}
              </div>
            )}

            {/* Help */}
            <button type="button" onClick={() => setHelpOpen(true)} className="icon-btn h-9 w-9 sm:h-10 sm:w-10" aria-label="Help and demo guide" title="Help">
              <HelpCircle className="h-[18px] w-[18px]" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpen(open === 'notifications' ? null : 'notifications')}
                className="icon-btn relative h-9 w-9 sm:h-10 sm:w-10"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                aria-haspopup="menu"
                aria-expanded={open === 'notifications'}
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-canvas">
                    {unreadCount}
                  </span>
                )}
              </button>

              {open === 'notifications' && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(calc(100vw-1.5rem),360px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
                  role="menu"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <div>
                      <div className="text-sm font-bold text-ink">Notifications</div>
                      <div className="text-[11px] text-muted">{unreadCount > 0 ? `${unreadCount} unread` : 'You are all caught up'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      disabled={unreadCount === 0}
                      className="rounded-lg px-2 py-1 text-[11px] font-bold text-brand-600 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-300 dark:hover:bg-white/5"
                    >
                      Mark all as read
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-muted">No notifications yet.</div>
                  ) : (
                    <div className="scroll-thin max-h-[min(60vh,380px)] overflow-y-auto">
                      {notifications.map((item) => {
                        const style = NOTIFICATION_STYLES[item.type] ?? NOTIFICATION_STYLES.system;
                        const Icon = style.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleNotificationClick(item)}
                            className="flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition last:border-b-0 hover:bg-ink/[0.03]"
                          >
                            <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', style.className)}>
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-start justify-between gap-2">
                                <span className="text-[13px] font-semibold leading-snug text-ink">{item.title}</span>
                                {!item.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
                              </span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.body}</span>
                              <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-muted/80">
                                {relativeTime(item.createdAt)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            {/* Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpen(open === 'profile' ? null : 'profile')}
                className="ml-0.5 flex items-center gap-1.5 rounded-full p-0.5 transition hover:ring-4 hover:ring-brand-500/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25"
                aria-label="Open profile menu"
                aria-haspopup="menu"
                aria-expanded={open === 'profile'}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-[11px] font-bold text-white ring-2 ring-surface sm:h-9 sm:w-9 sm:text-xs">
                  {initials(profile.fullName)}
                </span>
                <ChevronDown className={cn('hidden h-3.5 w-3.5 text-muted transition-transform sm:block', open === 'profile' && 'rotate-180')} />
              </button>

              {open === 'profile' && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift"
                  role="menu"
                >
                  <div className="px-3 py-2.5">
                    <div className="truncate text-sm font-bold text-ink">{profile.fullName}</div>
                    <div className="truncate text-xs text-muted">{profile.email}</div>
                    <div className="mt-1.5 inline-flex rounded-full bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-brand-700 dark:text-brand-200">
                      {profile.role}
                    </div>
                  </div>
                  <div className="my-1 h-px bg-line" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(null);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-ink/[0.045]"
                  >
                    <UserRound className="h-4 w-4 text-muted" />
                    Profile settings
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(null);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-ink/[0.045]"
                  >
                    <Settings className="h-4 w-4 text-muted" />
                    Workspace settings
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(null);
                      setHelpOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-ink transition hover:bg-ink/[0.045]"
                  >
                    <HelpCircle className="h-4 w-4 text-muted" />
                    Help &amp; guide
                  </button>
                  <div className="my-1 h-px bg-line" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </header>

      <Modal
        open={helpOpen}
        onClose={closeHelp}
        title={dataMode === 'demo' ? 'Help & demo guide' : 'Help & guide'}
        description={
          dataMode === 'demo'
            ? 'A quick tour of Luma. You are currently viewing sample demo data.'
            : 'A quick tour of Luma. Use Settings → Appearance to switch between Real data and Demo data anytime.'
        }
        size="lg"
        footer={<Button onClick={closeHelp}>Got it</Button>}
      >
        <div className="space-y-6">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Three steps to your first post</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                { step: '1', title: 'Pick a business', text: 'Use the switcher in the top bar to change the brand, audience and brand tone for every AI result.' },
                { step: '2', title: 'Create with AI', text: 'Open AI Post Creator or AI Reel Creator. Add a topic, generate copy or a script, then edit the design.' },
                { step: '3', title: 'Save or schedule', text: 'Keep it as a draft, pick a date, or mark it as published (simulated). Find it later in the Content Library.' },
              ].map((item) => (
                <div key={item.step} className="rounded-2xl border border-line bg-surface2/60 p-3.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">{item.step}</span>
                  <div className="mt-2.5 text-[13px] font-bold text-ink">{item.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{item.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Jump into a flow</h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {HELP_LINKS.map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.to}
                    type="button"
                    onClick={() => {
                      closeHelp();
                      navigate(link.to);
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3 text-left text-[13px] font-semibold text-ink transition hover:border-brand-200 hover:bg-brand-50/60 dark:hover:border-brand-500/30 dark:hover:bg-white/[0.04]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-brand-600 dark:text-brand-300" />
                      {link.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted" />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Good to know</h3>
            <div className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line">
              <details className="group px-4 py-3 open:bg-surface2/50">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-semibold text-ink">
                  Real data vs. Demo data
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  In <strong>Real data</strong> mode, businesses, products, content, credits, and Meta/Instagram profile data come from the Luma API.
                  In <strong>Demo data</strong> mode, built-in sample JSON files and local template AI are used without touching your database or credits.
                </p>
              </details>
              <details className="group px-4 py-3 open:bg-surface2/50">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-semibold text-ink">
                  Where is my content saved?
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  When signed in with Real data, businesses, products, and content are saved to SQL Server via the Luma API, with a local browser cache for speed.
                  Demo data stays in your browser only.
                </p>
              </details>
              <details className="group px-4 py-3 open:bg-surface2/50">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-semibold text-ink">
                  Is there a faster way to search?
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  Press Ctrl + K (or Cmd + K on a Mac) to jump to search. Search finds pages, businesses, posts and reels.
                </p>
              </details>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
