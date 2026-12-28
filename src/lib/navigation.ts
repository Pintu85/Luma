import type { ComponentType } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarDays,
  CreditCard,
  Film,
  FolderOpen,
  History,
  ImagePlus,
  Images,
  LayoutDashboard,
  LineChart,
  Megaphone,
  Bot,
  PlusCircle,
  Link2,
  MessageSquare,
  Palette,
  Package,
  Settings,
  Settings2,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';
import { FacebookGlyph } from '@/components/ui/FacebookGlyph';

export type NavIcon = ComponentType<{ className?: string }>;

export interface NavItem {
  to: string;
  label: string;
  icon: NavIcon;
  keywords?: string;
  /** Match the path exactly (used for section overview links). */
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, keywords: 'overview home stats' },
      { to: '/analytics', label: 'Analytics', icon: LineChart, keywords: 'analytics insights reach engagement followers instagram facebook performance' },
      { to: '/business', label: 'My Business', icon: Store, keywords: 'profile brand logo colors' },
      { to: '/products', label: 'Products', icon: Package, keywords: 'catalogue catalog items prices images' },
      { to: '/billing', label: 'Billing & Email', icon: CreditCard, keywords: 'billing payment email resend razorpay credits' },
      { to: '/notifications', label: 'Notifications', icon: Bell, keywords: 'notifications alerts bell unread messages updates' },
      { to: '/activity', label: 'Activity', icon: History, keywords: 'activity history log timeline audit actions' },
    ],
  },
  {
    label: 'AI Studio',
    items: [
      { to: '/post-creator', label: 'AI Post Creator', icon: Sparkles, keywords: 'caption design instagram post' },
      { to: '/reel-creator', label: 'AI Reel Creator', icon: Film, keywords: 'reel script storyboard video' },
      { to: '/assistant', label: 'AI Content Assistant', icon: MessageSquare, keywords: 'chat ideas hashtags plan' },
      { to: '/image-studio', label: 'AI Image Studio', icon: ImagePlus, keywords: 'ai image generation generate picture photo banner ad gemini' },
      { to: '/creatives', label: 'Creative Studio', icon: Palette, keywords: 'canvas template creative design product' },
    ],
  },
  {
    label: 'Shopify',
    items: [
      { to: '/shopify', label: 'Shopify Overview', icon: Store, keywords: 'shopify store ecommerce sales dashboard', end: true },
      { to: '/shopify/products', label: 'Products', icon: Package, keywords: 'shopify catalog items variants prices' },
      { to: '/shopify/orders', label: 'Orders', icon: ShoppingBag, keywords: 'shopify orders refunds fulfillment cancel' },
      { to: '/shopify/customers', label: 'Customers', icon: Users, keywords: 'shopify customers segments repeat' },
      { to: '/shopify/inventory', label: 'Inventory', icon: Boxes, keywords: 'shopify stock levels low stock locations' },
      { to: '/shopify/analytics', label: 'Sales Analytics', icon: BarChart3, keywords: 'shopify analytics revenue refunds reports' },
      { to: '/shopify/settings', label: 'Shopify Settings', icon: Settings2, keywords: 'shopify settings sync webhooks disconnect' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { to: '/meta-ads', label: 'Meta Ads', icon: Megaphone, keywords: 'meta ads facebook instagram advertising spend impressions reach clicks ctr cpc roas', end: true },
      { to: '/meta-ads/campaigns', label: 'Ad Campaigns', icon: BarChart3, keywords: 'meta ads campaigns pause resume ad sets ads' },
      { to: '/meta-ads/new', label: 'New Campaign', icon: PlusCircle, keywords: 'meta ads create campaign budget audience creative' },
      { to: '/meta-ads/assistant', label: 'AI Ads Assistant', icon: Bot, keywords: 'meta ads ai headlines primary text audience suggestions' },
      { to: '/meta-ads/accounts', label: 'Ad Accounts', icon: Link2, keywords: 'meta ads connect ad account disconnect permissions' },
    ],
  },
  {
    label: 'Content',
    items: [
      { to: '/library', label: 'Content Library', icon: FolderOpen, keywords: 'drafts posts reels search manage' },
      { to: '/media', label: 'Media Library', icon: Images, keywords: 'media images videos uploads files designs storage assets' },
      { to: '/calendar', label: 'Social Media Calendar', icon: CalendarDays, keywords: 'schedule month week events' },
      { to: '/instagram', label: 'Instagram Manager', icon: InstagramGlyph, keywords: 'account followers insights analytics' },
      { to: '/facebook', label: 'Facebook Manager', icon: FacebookGlyph, keywords: 'facebook page posts scheduled published' },
      { to: '/social-accounts', label: 'Social Accounts', icon: Share2, keywords: 'facebook page connect instagram accounts tokens' },
    ],
  },
];

export const SETTINGS_NAV: NavItem = {
  to: '/settings',
  label: 'Settings',
  icon: Settings,
  keywords: 'profile brand notifications ai theme preferences',
};

export const ALL_NAV_ITEMS: NavItem[] = [...NAV_GROUPS.flatMap((group) => group.items), SETTINGS_NAV];
