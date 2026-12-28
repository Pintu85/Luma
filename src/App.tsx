import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { ToastHost } from '@/components/ui/ToastHost';
import { Assistant } from '@/pages/Assistant';
import { Business } from '@/pages/Business';
import { SignUp } from '@/pages/SignUp';
import { VerifyEmail } from '@/pages/VerifyEmail';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ResetPassword } from '@/pages/ResetPassword';
import { AdminLayout } from '@/pages/admin/AdminLayout';
import { AdminDashboard } from '@/pages/admin/AdminDashboard';
import { AdminUsers } from '@/pages/admin/AdminUsers';
import { AdminLogin } from '@/pages/admin/AdminLogin';
import { AdminIntegrations } from '@/pages/admin/AdminIntegrations';
import { AdminBilling } from '@/pages/admin/AdminBilling';
import { Billing } from '@/pages/Billing';
import { CreativeStudio } from '@/pages/CreativeStudio';
import { AiImageStudio } from '@/pages/AiImageStudio';
import { CalendarPage } from '@/pages/Calendar';
import { Dashboard } from '@/pages/Dashboard';
import { InstagramManager } from '@/pages/InstagramManager';
import { FacebookManager } from '@/pages/FacebookManager';
import { Library } from '@/pages/Library';
import { MediaLibrary } from '@/pages/MediaLibrary';
import { AdminMedia } from '@/pages/admin/AdminMedia';
import { AdminMusic } from '@/pages/admin/AdminMusic';
import { AdminAnalytics } from '@/pages/admin/AdminAnalytics';
import { Analytics } from '@/pages/Analytics';
import { Login } from '@/pages/Login';
import { PostCreator } from '@/pages/PostCreator';
import { Products } from '@/pages/Products';
import { ReelCreator } from '@/pages/ReelCreator';
import { Settings } from '@/pages/Settings';
import { Notifications } from '@/pages/Notifications';
import { Activity } from '@/pages/Activity';
import { MetaAdsOverview } from '@/pages/metaAds/MetaAdsOverview';
import { MetaAdsCampaigns } from '@/pages/metaAds/MetaAdsCampaigns';
import { MetaAdsCreate } from '@/pages/metaAds/MetaAdsCreate';
import { MetaAdsAssistant } from '@/pages/metaAds/MetaAdsAssistant';
import { MetaAdsAccounts } from '@/pages/metaAds/MetaAdsAccounts';
import { applyAccent } from '@/lib/themes';
import { startSlidingSelection } from '@/lib/slidingSelection';
import { SocialAccounts } from '@/pages/SocialAccounts';
import { ShopifyAnalytics } from '@/pages/shopify/ShopifyAnalytics';
import { ShopifyCustomers } from '@/pages/shopify/ShopifyCustomers';
import { ShopifyInventory } from '@/pages/shopify/ShopifyInventory';
import { ShopifyOrders } from '@/pages/shopify/ShopifyOrders';
import { ShopifyOverview } from '@/pages/shopify/ShopifyOverview';
import { ShopifyProducts } from '@/pages/shopify/ShopifyProducts';
import { ShopifySettings } from '@/pages/shopify/ShopifySettings';
import { useAppStore } from '@/store/useAppStore';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const authed = useAppStore((state) => state.authed);
  const location = useLocation();
  if (!authed) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <>{children}</>;
}

/** Remount the studio when the query string changes so ?id= or ?topic= always loads fresh. */
function PostCreatorRoute() {
  const location = useLocation();
  return <PostCreator key={location.search} />;
}

function ReelCreatorRoute() {
  const location = useLocation();
  return <ReelCreator key={location.search} />;
}

function RootRedirect() {
  const authed = useAppStore((state) => state.authed);
  return <Navigate to={authed ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  const theme = useAppStore((state) => state.settings.theme);
  const accent = useAppStore((state) => state.settings.accent);

  // Glass highlights glide between filters, tabs and choice cards.
  useEffect(() => startSlidingSelection(), []);

  useEffect(() => {
    applyAccent(accent);
  }, [accent]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', dark);
      root.style.colorScheme = dark ? 'dark' : 'light';
    };
    apply();
    if (theme !== 'system') return;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="integrations" element={<AdminIntegrations />} />
          <Route path="billing" element={<AdminBilling />} />
          <Route path="media" element={<AdminMedia />} />
          <Route path="music" element={<AdminMusic />} />
          <Route path="analytics" element={<AdminAnalytics />} />
        </Route>
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/business" element={<Business />} />
          <Route path="/products" element={<Products />} />
          <Route path="/post-creator" element={<PostCreatorRoute />} />
          <Route path="/reel-creator" element={<ReelCreatorRoute />} />
          <Route path="/library" element={<Library />} />
          <Route path="/media" element={<MediaLibrary />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/creatives" element={<CreativeStudio />} />
          <Route path="/image-studio" element={<AiImageStudio />} />
          <Route path="/instagram" element={<InstagramManager />} />
          <Route path="/facebook" element={<FacebookManager />} />
          <Route path="/social-accounts" element={<SocialAccounts />} />
          <Route path="/shopify" element={<ShopifyOverview />} />
          <Route path="/shopify/products" element={<ShopifyProducts />} />
          <Route path="/shopify/orders" element={<ShopifyOrders />} />
          <Route path="/shopify/customers" element={<ShopifyCustomers />} />
          <Route path="/shopify/inventory" element={<ShopifyInventory />} />
          <Route path="/shopify/analytics" element={<ShopifyAnalytics />} />
          <Route path="/shopify/settings" element={<ShopifySettings />} />
          <Route path="/meta-ads" element={<MetaAdsOverview />} />
          <Route path="/meta-ads/campaigns" element={<MetaAdsCampaigns />} />
          <Route path="/meta-ads/new" element={<MetaAdsCreate />} />
          <Route path="/meta-ads/assistant" element={<MetaAdsAssistant />} />
          <Route path="/meta-ads/accounts" element={<MetaAdsAccounts />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/activity" element={<Activity />} />
        </Route>
        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<RootRedirect />} />
      </Routes>
      <ToastHost />
    </>
  );
}
