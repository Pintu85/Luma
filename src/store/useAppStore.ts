import { create } from 'zustand';
import type {
  AppNotification,
  AppSettings,
  Business,
  ChatMessage,
  ContentPost,
  ContentStatus,
  Reel,
  Toast,
  ToastTone,
} from '@/types';
import settingsSeed from '@/data/settings.json';
import notificationsSeed from '@/data/notifications.json';
import { DEMO_CREDENTIALS } from '@/lib/constants';
import { addDays, errorMessage, uid } from '@/lib/utils';
import * as storage from '@/services/storageService';
import * as businessService from '@/services/businessService';
import * as postService from '@/services/postService';
import * as reelService from '@/services/reelService';
import * as calendarService from '@/services/calendarService';

const { STORAGE_KEYS } = storage;

const seedSettings = settingsSeed as unknown as AppSettings;
const initialSettings = storage.readSeed<AppSettings>(STORAGE_KEYS.settings, seedSettings);
const initialBusinesses = businessService.listBusinesses();
const initialActiveBusiness = businessService.getActiveBusinessId();
const initialPosts = postService.listPosts();
const initialReels = reelService.listReels();
const initialNotifications = storage.readSeed<AppNotification[]>(
  STORAGE_KEYS.notifications,
  notificationsSeed as unknown as AppNotification[],
);

export interface LoginResult {
  ok: boolean;
  error?: string;
}

interface AppStore {
  // Session
  authed: boolean;
  login: (email: string, password: string, remember: boolean) => LoginResult;
  loginDemo: () => void;
  logout: () => void;

  // Workspace data
  businesses: Business[];
  activeBusinessId: string;
  posts: ContentPost[];
  reels: Reel[];
  notifications: AppNotification[];
  settings: AppSettings;
  chat: ChatMessage[];

  // UI
  toasts: Toast[];
  sidebarCollapsed: boolean;
  toast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
  toggleSidebar: () => void;

  // Business actions
  setActiveBusiness: (id: string) => void;
  updateBusiness: (id: string, patch: Partial<Business>) => boolean;
  addBusiness: (input: Omit<Business, 'id'>) => Business | null;

  // Post actions
  savePost: (post: ContentPost) => boolean;
  deletePost: (id: string) => void;
  duplicatePost: (id: string) => ContentPost | null;
  setPostStatus: (id: string, status: ContentStatus, scheduledAt?: string | null) => boolean;
  reschedulePost: (id: string, date: Date) => boolean;

  // Reel actions
  saveReel: (reel: Reel) => boolean;
  deleteReel: (id: string) => void;
  duplicateReel: (id: string) => Reel | null;
  setReelStatus: (id: string, status: ContentStatus, scheduledAt?: string | null) => boolean;
  rescheduleReel: (id: string, date: Date) => boolean;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Settings and AI
  updateSettings: (patch: Partial<AppSettings>) => boolean;
  spendCredit: () => boolean;
  setChatMessages: (messages: ChatMessage[]) => void;
  clearChat: () => void;
  resetWorkspace: () => void;
}

function persistNotifications(notifications: AppNotification[]): void {
  try {
    storage.writeStorage(STORAGE_KEYS.notifications, notifications);
  } catch {
    // Notifications are not critical. Keep the in-memory state.
  }
}

export const useAppStore = create<AppStore>((set, get) => ({
  authed: storage.hasStoredSession(),

  login: (email, password, remember) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Enter your email and password to continue.' };
    }
    if (cleanEmail !== DEMO_CREDENTIALS.email || password !== DEMO_CREDENTIALS.password) {
      return { ok: false, error: 'That email or password is not correct. Use the demo details below.' };
    }
    storage.createStoredSession(remember);
    set({ authed: true });
    return { ok: true };
  },

  loginDemo: () => {
    storage.createStoredSession(true);
    set({ authed: true });
  },

  logout: () => {
    storage.clearStoredSession();
    set({ authed: false });
  },

  businesses: initialBusinesses,
  activeBusinessId: initialActiveBusiness,
  posts: initialPosts,
  reels: initialReels,
  notifications: initialNotifications,
  settings: initialSettings,
  chat: storage.readStorage<ChatMessage[]>(STORAGE_KEYS.chat, []),

  toasts: [],
  sidebarCollapsed: storage.readStorage<boolean>('ui:sidebarCollapsed', false),

  toast: (message, tone = 'success') => {
    const id = uid('toast');
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, message, tone }] }));
    window.setTimeout(() => get().dismissToast(id), tone === 'error' ? 5600 : 4200);
  },

  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),

  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    set({ sidebarCollapsed: next });
    try {
      storage.writeStorage('ui:sidebarCollapsed', next);
    } catch {
      // Preference only. Ignore storage errors.
    }
  },

  setActiveBusiness: (id) => {
    try {
      const activeId = businessService.setActiveBusinessId(id);
      set({ activeBusinessId: activeId });
    } catch (error) {
      get().toast(errorMessage(error), 'error');
    }
  },

  updateBusiness: (id, patch) => {
    try {
      const businesses = businessService.updateBusiness(id, patch);
      set({ businesses });
      return true;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  addBusiness: (input) => {
    try {
      const { business, businesses } = businessService.createBusiness(input);
      const activeBusinessId = businessService.setActiveBusinessId(business.id);
      set({ businesses, activeBusinessId });
      return business;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return null;
    }
  },

  savePost: (post) => {
    try {
      const posts = postService.upsertPost(post);
      set({ posts });
      return true;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  deletePost: (id) => {
    try {
      const posts = postService.deletePost(id);
      set({ posts });
      get().toast('Post deleted.', 'success');
    } catch (error) {
      get().toast(errorMessage(error), 'error');
    }
  },

  duplicatePost: (id) => {
    try {
      const result = postService.duplicatePost(id);
      if (!result) return null;
      set({ posts: result.posts });
      get().toast('Post duplicated as a new draft.', 'success');
      return result.copy;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return null;
    }
  },

  setPostStatus: (id, status, scheduledAt) => {
    const existing = get().posts.find((post) => post.id === id);
    if (!existing) return false;
    const now = new Date().toISOString();
    const next: ContentPost = {
      ...existing,
      status,
      scheduledAt:
        status === 'scheduled' ? scheduledAt ?? existing.scheduledAt ?? addDays(new Date(), 1).toISOString() : null,
      publishedAt: status === 'published' ? now : null,
      updatedAt: now,
    };
    return get().savePost(next);
  },

  reschedulePost: (id, date) => {
    try {
      const ok = calendarService.rescheduleContent('post', id, date);
      if (ok) set({ posts: postService.listPosts(), reels: reelService.listReels() });
      return ok;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  saveReel: (reel) => {
    try {
      const reels = reelService.upsertReel(reel);
      set({ reels });
      return true;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  deleteReel: (id) => {
    try {
      const reels = reelService.deleteReel(id);
      set({ reels });
      get().toast('Reel deleted.', 'success');
    } catch (error) {
      get().toast(errorMessage(error), 'error');
    }
  },

  duplicateReel: (id) => {
    try {
      const result = reelService.duplicateReel(id);
      if (!result) return null;
      set({ reels: result.reels });
      get().toast('Reel duplicated as a new draft.', 'success');
      return result.copy;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return null;
    }
  },

  setReelStatus: (id, status, scheduledAt) => {
    const existing = get().reels.find((reel) => reel.id === id);
    if (!existing) return false;
    const now = new Date().toISOString();
    const next: Reel = {
      ...existing,
      status,
      scheduledAt:
        status === 'scheduled' ? scheduledAt ?? existing.scheduledAt ?? addDays(new Date(), 1).toISOString() : null,
      publishedAt: status === 'published' ? now : null,
      updatedAt: now,
    };
    return get().saveReel(next);
  },

  rescheduleReel: (id, date) => {
    try {
      const ok = calendarService.rescheduleContent('reel', id, date);
      if (ok) set({ posts: postService.listPosts(), reels: reelService.listReels() });
      return ok;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  markNotificationRead: (id) => {
    const notifications = get().notifications.map((item) => (item.id === id ? { ...item, read: true } : item));
    persistNotifications(notifications);
    set({ notifications });
  },

  markAllNotificationsRead: () => {
    const notifications = get().notifications.map((item) => ({ ...item, read: true }));
    persistNotifications(notifications);
    set({ notifications });
  },

  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    try {
      storage.writeStorage(STORAGE_KEYS.settings, settings);
      set({ settings });
      return true;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  spendCredit: () => {
    const current = get().settings;
    if (current.ai.credits <= 0) return false;
    return get().updateSettings({ ai: { ...current.ai, credits: current.ai.credits - 1 } });
  },

  setChatMessages: (messages) => {
    set({ chat: messages });
    try {
      storage.writeStorage(STORAGE_KEYS.chat, messages);
    } catch {
      // Chat history is optional. Keep it in memory if storage is full.
    }
  },

  clearChat: () => get().setChatMessages([]),

  resetWorkspace: () => {
    storage.clearWorkspaceStorage();
    window.location.replace('/dashboard');
  },
}));
