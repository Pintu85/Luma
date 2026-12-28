import { create } from 'zustand';
import {
  deleteNotification,
  fetchNotifications,
  fetchRealtimeTicket,
  markAllNotificationsRead,
  markNotificationRead,
  mergeById,
  type NotificationCategory,
  type ServerNotification,
} from '@/services/notificationsApi';
import { NotificationSocket, type SocketStatus } from '@/services/notificationSocket';

const RECENT_LIMIT = 10;

interface NotificationState {
  /** Newest notifications for the bell. */
  recent: ServerNotification[];
  unreadCount: number;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  status: SocketStatus;
  /** Bumped on every live change, so open pages can refresh. */
  version: number;
  start: () => void;
  stop: () => void;
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: (category?: NotificationCategory | null) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

let socket: NotificationSocket | null = null;
let listenersAttached = false;

function onVisible() {
  if (document.visibilityState === 'visible') socket?.reconnectNow();
}
function onOnline() {
  socket?.reconnectNow();
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  recent: [],
  unreadCount: 0,
  loaded: false,
  loading: false,
  error: null,
  status: 'idle',
  version: 0,

  start: () => {
    if (socket) return;
    socket = new NotificationSocket(
      {
        onNotification: (notification, unreadCount) =>
          set((state) => ({
            recent: mergeById(state.recent, [notification], 'start').slice(0, RECENT_LIMIT),
            unreadCount,
            version: state.version + 1,
          })),
        // Another tab read or deleted something: update the count and the bell's list.
        onUnreadCount: (unreadCount) => {
          set((state) => ({ unreadCount, version: state.version + 1 }));
          void get().refresh();
        },
        // After a (re)connection, fetch what may have arrived while offline.
        onConnected: () => void get().refresh(),
        onStatus: (status) => set({ status }),
      },
      { getTicket: fetchRealtimeTicket },
    );
    socket.start();
    if (!listenersAttached && typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('online', onOnline);
      listenersAttached = true;
    }
    void get().refresh();
  },

  stop: () => {
    socket?.stop();
    socket = null;
    if (listenersAttached && typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      listenersAttached = false;
    }
    set({ recent: [], unreadCount: 0, loaded: false, error: null, status: 'idle' });
  },

  refresh: async () => {
    set({ loading: true });
    try {
      const page = await fetchNotifications({ limit: RECENT_LIMIT });
      set({ recent: page.items, unreadCount: page.unreadCount, loaded: true, loading: false, error: null });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : 'Notifications could not be loaded.' });
    }
  },

  markRead: async (id) => {
    const target = get().recent.find((n) => n.id === id);
    if (target && !target.isRead) {
      set((state) => ({
        recent: state.recent.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
        unreadCount: Math.max(0, state.unreadCount - 1),
      }));
    }
    try {
      const result = await markNotificationRead(id);
      set((state) => ({ unreadCount: result.unreadCount, version: state.version + 1 }));
    } catch {
      void get().refresh();
    }
  },

  markAllRead: async (category) => {
    set((state) => ({
      recent: state.recent.map((n) => (!category || n.category === category ? { ...n, isRead: true } : n)),
    }));
    try {
      const result = await markAllNotificationsRead(category);
      set((state) => ({ unreadCount: result.unreadCount, version: state.version + 1 }));
    } catch {
      void get().refresh();
    }
  },

  remove: async (id) => {
    const result = await deleteNotification(id);
    set((state) => ({
      recent: state.recent.filter((n) => n.id !== id),
      unreadCount: result.unreadCount,
      version: state.version + 1,
    }));
  },
}));
