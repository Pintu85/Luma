import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronUp, PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { NAV_GROUPS, SETTINGS_NAV } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

const CREDITS_OPEN_KEY = 'luma.sidebar.creditsOpen';

function readCreditsOpen(): boolean {
  try {
    return window.localStorage.getItem(CREDITS_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

export interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);
  const credits = useAppStore((state) => state.settings.ai.credits);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const isLive = authMode === 'api' && dataMode === 'real';
  const totalCredits = 50;
  const [creditsOpen, setCreditsOpen] = useState(readCreditsOpen);
  const toggleCredits = () => {
    setCreditsOpen((open) => {
      try {
        window.localStorage.setItem(CREDITS_OPEN_KEY, open ? '0' : '1');
      } catch {
        /* the preference just will not be remembered */
      }
      return !open;
    });
  };
  // Position of the glass pill behind the selected item. Null when the page is not in this list.
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const [lens, setLens] = useState<{ y: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    setLens(active ? { y: active.offsetTop, height: active.offsetHeight } : null);
  }, [pathname, collapsed]);

  const percent = Math.max(0, Math.min(100, Math.round((credits / totalCredits) * 100)));

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCloseMobile}
            className="fixed inset-0 z-40 bg-[#0c0a1d]/50 backdrop-blur-sm lg:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <aside
        className={cn(
          'fixed inset-y-3 left-3 z-50 flex w-[260px] flex-col rounded-[30px] glass-panel glass-drawer transition-[width,transform] duration-300 ease-out lg:translate-x-0',
          collapsed ? 'lg:w-[72px]' : 'lg:w-[248px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-[calc(100%+24px)]',
        )}
        aria-label="Main navigation"
      >
        <div className={cn('flex h-[72px] shrink-0 items-center', collapsed ? 'justify-center px-3' : 'justify-between px-5')}>
          <NavLink to="/dashboard" onClick={onCloseMobile} className="rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20" aria-label="Luma dashboard">
            <Logo compact={collapsed} />
          </NavLink>
          <button type="button" onClick={onCloseMobile} className="icon-btn lg:hidden" aria-label="Close navigation">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Desktop collapse toggle, floating on the sidebar edge */}
        <button
          type="button"
          onClick={toggleSidebar}
          className="absolute -right-3 top-[86px] z-10 hidden h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-soft transition hover:border-brand-300 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 lg:flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </button>

        <nav ref={navRef} className="scroll-thin relative min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-1">
          {lens && (
            <span
              className="nav-lens glass-drop"
              style={{ transform: `translateY(${lens.y}px)`, height: lens.height }}
              aria-hidden="true"
            />
          )}
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.label} className={cn(groupIndex > 0 && 'mt-5')}>
              <div
                className={cn(
                  'mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted/80',
                  collapsed && 'sr-only',
                )}
              >
                {group.label}
              </div>
              {collapsed && groupIndex > 0 && <div className="mx-auto mb-3 mt-1 h-px w-7 bg-line" aria-hidden="true" />}
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={onCloseMobile}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'nav-item group relative flex items-center gap-3 px-3 py-2.5 text-[13.5px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                          isActive
                            ? 'text-[color:var(--lg-drop-text)]'
                            : 'text-muted hover:bg-ink/[0.045] hover:text-ink',
                          collapsed && 'justify-center px-0',
                        )
                      }
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span className={cn('truncate', collapsed && 'sr-only')}>{item.label}</span>
                      {!collapsed && (
                        <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-0 transition-opacity group-[.active]:opacity-80" aria-hidden="true" />
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-line px-3 pb-4 pt-3">
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCredits}
              aria-expanded={creditsOpen}
              aria-controls="sidebar-ai-credits"
              className="mb-2 flex w-full items-center gap-2 rounded-full px-3 py-2 text-[13px] font-semibold text-muted transition-colors hover:bg-ink/[0.045] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>AI credits</span>
              <span className="ml-auto text-xs font-medium">{credits} left</span>
              <ChevronUp className={cn('h-4 w-4 shrink-0 transition-transform duration-200', !creditsOpen && 'rotate-180')} aria-hidden="true" />
            </button>
          )}
          {!collapsed && creditsOpen && (
            <div id="sidebar-ai-credits" className="mb-3 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-950 via-brand-800 to-brand-600 p-4 text-white shadow-glow">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/75">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  AI credits
                </span>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-bold',
                    isLive ? 'bg-emerald-400/20 text-emerald-100' : 'bg-white/15 text-white',
                  )}
                >
                  {isLive ? 'Live' : 'Demo'}
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold leading-none tracking-tight">{credits}</span>
                <span className="text-[11px] font-medium text-white/65">of {totalCredits} left</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-white/70">
                Each AI generation uses one credit. Top up in Settings.
              </p>
            </div>
          )}

          <NavLink
            to={SETTINGS_NAV.to}
            onClick={onCloseMobile}
            title={collapsed ? SETTINGS_NAV.label : undefined}
            aria-label={collapsed ? SETTINGS_NAV.label : undefined}
            className={({ isActive }) =>
              cn(
                'nav-item group relative flex items-center gap-3 px-3 py-2.5 text-[13.5px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                isActive ? 'glass-drop' : 'text-muted hover:bg-ink/[0.045] hover:text-ink',
                collapsed && 'justify-center px-0',
              )
            }
          >
            <SETTINGS_NAV.icon className="h-[18px] w-[18px] shrink-0" />
            <span className={cn('truncate', collapsed && 'sr-only')}>{SETTINGS_NAV.label}</span>
          </NavLink>
        </div>
      </aside>
    </>
  );
}
