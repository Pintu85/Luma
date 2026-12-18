import type { ComponentType } from 'react';
import {
  CalendarDays,
  CreditCard,
  Film,
  FolderOpen,
  LayoutDashboard,
  MessageSquare,
  Palette,
  Package,
  Settings,
  Shield,
  Sparkles,
  Store,
} from 'lucide-react';
import { InstagramGlyph } from '@/components/ui/InstagramGlyph';

export type NavIcon = ComponentType<{ className?: string }>;

export interface NavItem {
  to: string;
  label: string;
  icon: NavIcon;
  keywords?: string;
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
      { to: '/business', label: 'My Business', icon: Store, keywords: 'profile brand logo colors' },
      { to: '/products', label: 'Products', icon: Package, keywords: 'catalogue catalog items prices images' },
      { to: '/admin', label: 'Admin Dashboard', icon: Shield, keywords: 'admin users usage credits' },
      { to: '/billing', label: 'Billing & Email', icon: CreditCard, keywords: 'billing payment email resend razorpay credits' },
    ],
  },
  {
    label: 'AI Studio',
    items: [
      { to: '/post-creator', label: 'AI Post Creator', icon: Sparkles, keywords: 'caption design instagram post' },
      { to: '/reel-creator', label: 'AI Reel Creator', icon: Film, keywords: 'reel script storyboard video' },
      { to: '/assistant', label: 'AI Content Assistant', icon: MessageSquare, keywords: 'chat ideas hashtags plan' },
      { to: '/creatives', label: 'Creative Studio', icon: Palette, keywords: 'canvas template creative design product' },
    ],
  },
  {
    label: 'Content',
    items: [
      { to: '/library', label: 'Content Library', icon: FolderOpen, keywords: 'drafts posts reels search manage' },
      { to: '/calendar', label: 'Social Media Calendar', icon: CalendarDays, keywords: 'schedule month week events' },
      { to: '/instagram', label: 'Instagram Manager', icon: InstagramGlyph, keywords: 'account followers insights analytics' },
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
