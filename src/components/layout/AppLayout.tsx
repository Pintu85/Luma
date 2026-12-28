import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useNotificationStore } from '@/store/useNotificationStore';

export function AppLayout() {
  const collapsed = useAppStore((state) => state.sidebarCollapsed);
  const authed = useAppStore((state) => state.authed);
  const authMode = useAppStore((state) => state.authMode);
  const syncFromApi = useAppStore((state) => state.syncFromApi);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (authed && authMode === 'api') void syncFromApi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  // Live notifications for signed-in API users; closed again on sign-out or unmount.
  useEffect(() => {
    if (!authed || authMode !== 'api') return;
    useNotificationStore.getState().start();
    return () => useNotificationStore.getState().stop();
  }, [authed, authMode]);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen text-ink">
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div
        className={cn(
          'flex min-h-screen min-w-0 flex-col transition-[padding] duration-300 ease-out',
          collapsed ? 'lg:pl-[84px]' : 'lg:pl-[272px]',
        )}
      >
        <Topbar onOpenMobile={() => setMobileOpen(true)} />

        <main className="min-w-0 flex-1 px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12 lg:pt-8">
          <div className="mx-auto w-full max-w-[1500px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        <footer className="mt-auto px-4 pb-6 text-center text-[11px] font-medium text-muted/80 sm:px-6 lg:px-8">
          {authMode === 'api'
            ? 'Luma workspace · Businesses are saved to your account; content stays in this browser'
            : 'Luma local demo · Everything stays in this browser'}
        </footer>
      </div>
    </div>
  );
}
