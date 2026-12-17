import { create } from 'zustand';
import type {
  AiStatus,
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
import businessesSeed from '@/data/businesses.json';
import { DEMO_CREDENTIALS } from '@/lib/constants';
import { addDays, errorMessage, uid } from '@/lib/utils';
import * as storage from '@/services/storageService';
import * as businessService from '@/services/businessService';
import * as postService from '@/services/postService';
import * as reelService from '@/services/reelService';
import * as calendarService from '@/services/calendarService';
import * as authService from '@/services/authService';
import * as businessApi from '@/services/businessApi';
import * as contentApi from '@/services/contentApi';
import * as aiApi from '@/services/aiApi';
import { ApiError } from '@/services/apiClient';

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
const initialApiSession = authService.readApiSession();

export interface LoginResult {
  ok: boolean;
  error?: string;
}

/** 'api' = signed in with the real backend. 'demo' = local browser demo, no server. */
export type AuthMode = 'api' | 'demo';

interface AppStore {
  // Session
  authed: boolean;
  authMode: AuthMode;
  login: (email: string, password: string, remember: boolean) => Promise<LoginResult>;
  loginDemo: () => Promise<void>;
  logout: () => void;
  syncFromApi: () => Promise<void>;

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
  updateBusiness: (id: string, patch: Partial<Business>) => Promise<boolean>;
  addBusiness: (input: Omit<Business, 'id'>) => Promise<Business | null>;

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
  /** Server AI status (API mode only). null in the local demo. */
  aiStatus: AiStatus | null;
  loadAiStatus: () => Promise<void>;
  setAiCredits: (credits: number) => void;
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

export const useAppStore = create<AppStore>((set, get) => {
  /** Loads posts and reels from the API. On the first demo sign-in, it uploads the sample content once. */
  const loadApiContent = async (token: string, businesses: Business[]): Promise<{ posts: ContentPost[]; reels: Reel[] }> => {
    const content = await contentApi.fetchContent(token);
    if (content.posts.length > 0 || content.reels.length > 0) return content;

    const session = authService.readApiSession();
    const isDemo = session?.user.email.toLowerCase() === DEMO_CREDENTIALS.email;
    if (!isDemo || businesses.length === 0) return content;

    const seedBusinesses = businessesSeed as Business[];
    const idMap = new Map<string, string>();
    for (const apiBusiness of businesses) {
      const match = seedBusinesses.find((item) => item.name === apiBusiness.name);
      if (match) idMap.set(match.id, apiBusiness.id);
    }

    const posts = postService
      .listPosts()
      .filter((post) => idMap.has(post.businessId))
      .map((post) => ({ ...post, businessId: idMap.get(post.businessId)! }));
    const reels = reelService
      .listReels()
      .filter((reel) => idMap.has(reel.businessId))
      .map((reel) => ({ ...reel, businessId: idMap.get(reel.businessId)! }));
    if (posts.length === 0 && reels.length === 0) return content;

    await Promise.all([
      ...posts.map((post) => contentApi.upsertContent(token, post)),
      ...reels.map((reel) => contentApi.upsertContent(token, reel)),
    ]);
    return { posts, reels };
  };

  const cacheContent = (posts: ContentPost[], reels: Reel[]): void => {
    try {
      postService.savePosts(posts);
      reelService.saveReels(reels);
    } catch {
      // The local copy is only an offline cache.
    }
  };

  const pushContent = (item: ContentPost | Reel): void => {
    if (get().authMode !== 'api') return;
    const session = authService.readApiSession();
    if (!session) return;
    void contentApi.upsertContent(session.token, item).catch((error) => {
      get().toast(`Could not save to the server: ${errorMessage(error)}`, 'error');
    });
  };

  const removeContent = (type: 'post' | 'reel', id: string): void => {
    if (get().authMode !== 'api') return;
    const session = authService.readApiSession();
    if (!session) return;
    void contentApi.deleteContent(session.token, type, id).catch((error) => {
      get().toast(`Could not delete on the server: ${errorMessage(error)}`, 'error');
    });
  };

  const applyApiSession = async (session: authService.ApiSession, remember: boolean): Promise<void> => {
    authService.saveApiSession(session, remember);
    storage.createStoredSession(remember);
    const businesses = await businessApi.fetchBusinesses(session.token);
    const content = await loadApiContent(session.token, businesses);
    cacheContent(content.posts, content.reels);
    const stored = businessService.getActiveBusinessId();
    const activeBusinessId = businesses.some((business) => business.id === stored)
      ? stored
      : businesses[0]?.id ?? '';
    const settings = get().settings;
    const nextSettings = {
      ...settings,
      profile: { ...settings.profile, fullName: session.user.fullName, email: session.user.email, role: session.user.role },
    };
    try {
      storage.writeStorage(STORAGE_KEYS.settings, nextSettings);
    } catch {
      // Settings still update in memory.
    }
    set({
      authed: true,
      authMode: 'api',
      businesses,
      activeBusinessId,
      settings: nextSettings,
      posts: content.posts,
      reels: content.reels,
    });
    void get().loadAiStatus();
  };

  const enterLocalDemo = (remember: boolean): void => {
    storage.createStoredSession(remember);
    set({ authed: true, authMode: 'demo' });
  };

  return {
  authed: Boolean(initialApiSession) || storage.hasStoredSession(),
  authMode: initialApiSession ? 'api' : 'demo',

  login: async (email, password, remember) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Enter your email and password to continue.' };
    }
    try {
      const session = await authService.loginWithApi(cleanEmail, password);
      await applyApiSession(session, remember);
      return { ok: true };
    } catch (error) {
      if (error instanceof ApiError && error.isNetworkError) {
        // Keep the demo working when the API is offline.
        if (cleanEmail === DEMO_CREDENTIALS.email && password === DEMO_CREDENTIALS.password) {
          enterLocalDemo(remember);
          get().toast('The API server is offline. You are in the local demo workspace.', 'info');
          return { ok: true };
        }
        return { ok: false, error: 'The Luma server is not reachable. Start the API and try again.' };
      }
      return { ok: false, error: errorMessage(error) || 'That email or password is not correct.' };
    }
  },

  loginDemo: async () => {
    try {
      const session = await authService.loginWithApi(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
      await applyApiSession(session, true);
    } catch (error) {
      if (error instanceof ApiError && error.isNetworkError) {
        enterLocalDemo(true);
        get().toast('The API server is offline. You are in the local demo workspace.', 'info');
        return;
      }
      // The API is up but the demo sign-in failed. Fall back to the local demo.
      enterLocalDemo(true);
      get().toast('Demo sign-in on the server failed. Using the local demo workspace.', 'info');
    }
  },

  logout: () => {
    authService.clearApiSession();
    storage.clearStoredSession();
    set({ authed: false, authMode: 'demo', aiStatus: null });
  },

  syncFromApi: async () => {
    const session = authService.readApiSession();
    if (!session) return;
    try {
      const [businesses, me] = await Promise.all([
        businessApi.fetchBusinesses(session.token),
        authService.fetchMe(session.token).catch(() => session.user),
      ]);
      const content = await loadApiContent(session.token, businesses);
      cacheContent(content.posts, content.reels);
      const stored = get().activeBusinessId;
      const activeBusinessId = businesses.some((business) => business.id === stored)
        ? stored
        : businesses[0]?.id ?? '';
      const settings = get().settings;
      const nextSettings = {
        ...settings,
        profile: { ...settings.profile, fullName: me.fullName, email: me.email, role: me.role },
      };
      try {
        storage.writeStorage(STORAGE_KEYS.settings, nextSettings);
      } catch {
        // Settings still update in memory.
      }
      set({
        authMode: 'api',
        businesses,
        activeBusinessId,
        settings: nextSettings,
        posts: content.posts,
        reels: content.reels,
      });
      void get().loadAiStatus();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        authService.clearApiSession();
        storage.clearStoredSession();
        set({ authed: false, authMode: 'demo' });
      }
    }
  },

  businesses: initialBusinesses,
  activeBusinessId: initialActiveBusiness,
  posts: initialPosts,
  reels: initialReels,
  notifications: initialNotifications,
  settings: initialSettings,
  aiStatus: null,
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

  updateBusiness: async (id, patch) => {
    try {
      const session = authService.readApiSession();
      if (get().authMode === 'api' && session) {
        const existing = get().businesses.find((business) => business.id === id);
        if (!existing) return false;
        const updated = await businessApi.updateBusinessOnApi(session.token, { ...existing, ...patch, id: existing.id });
        set({ businesses: get().businesses.map((business) => (business.id === id ? updated : business)) });
        return true;
      }
      const businesses = businessService.updateBusiness(id, patch);
      set({ businesses });
      return true;
    } catch (error) {
      get().toast(errorMessage(error), 'error');
      return false;
    }
  },

  addBusiness: async (input) => {
    try {
      const session = authService.readApiSession();
      if (get().authMode === 'api' && session) {
        const business = await businessApi.createBusinessOnApi(session.token, input);
        const activeBusinessId = businessService.setActiveBusinessId(business.id);
        set({ businesses: [...get().businesses, business], activeBusinessId });
        return business;
      }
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
      pushContent(post);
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
      removeContent('post', id);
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
      pushContent(result.copy);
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
      if (ok) {
        set({ posts: postService.listPosts(), reels: reelService.listReels() });
        const updated = postService.listPosts().find((post) => post.id === id);
        if (updated) pushContent(updated);
      }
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
      pushContent(reel);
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
      removeContent('reel', id);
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
      pushContent(result.copy);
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
      if (ok) {
        set({ posts: postService.listPosts(), reels: reelService.listReels() });
        const updated = reelService.listReels().find((reel) => reel.id === id);
        if (updated) pushContent(updated);
      }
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
    // In API mode the server ledger takes the credit after a successful generation.
    if (get().authMode === 'api') return true;
    return get().updateSettings({ ai: { ...current.ai, credits: current.ai.credits - 1 } });
  },

  loadAiStatus: async () => {
    const session = authService.readApiSession();
    if (!session) return;
    try {
      const status = await aiApi.fetchAiStatus(session.token);
      set({ aiStatus: status });
      get().setAiCredits(status.credits);
    } catch {
      // Keep the last known status. A failed AI call shows its own error from the API.
    }
  },

  setAiCredits: (credits) => {
    const current = get().settings;
    if (current.ai.credits === credits) return;
    get().updateSettings({ ai: { ...current.ai, credits } });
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
  };
});
