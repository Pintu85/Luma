import { API_BASE_URL } from '@/services/apiClient';
import type { RealtimeTicket, ServerNotification } from '@/services/notificationsApi';

/**
 * A small client for the server's SignalR notification hub (JSON protocol over WebSocket), so no extra
 * package is needed. It only listens. Each connection uses a single-use ticket from the API, so the
 * access token never goes into a URL. It reconnects on its own with growing delays and closes cleanly.
 */

const RECORD_SEPARATOR = '\u001e';
const PING_INTERVAL_MS = 15_000; // the server drops clients that are silent for 30 s
const RECONNECT_DELAYS_MS = [0, 2_000, 5_000, 10_000, 30_000];

export type SocketStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'stopped';

export interface NotificationSocketHandlers {
  onNotification: (notification: ServerNotification, unreadCount: number) => void;
  onUnreadCount: (unreadCount: number) => void;
  /** Called after every (re)connection, so missed events can be fetched. */
  onConnected?: () => void;
  onStatus?: (status: SocketStatus) => void;
}

export interface NotificationSocketDeps {
  getTicket: () => Promise<RealtimeTicket>;
  createSocket?: (url: string) => WebSocket;
  baseUrl?: string;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
}

/** Turns http(s)://host into ws(s)://host and adds the hub path and ticket. */
export function hubUrl(baseUrl: string, hubPath: string, ticket: string): string {
  const base = baseUrl.replace(/^http/i, 'ws').replace(/\/+$/, '');
  return `${base}${hubPath}?ticket=${encodeURIComponent(ticket)}`;
}

/** Splits a WebSocket frame into SignalR JSON records (ignores anything unparsable). */
export function parseRecords(frame: string): Array<Record<string, unknown>> {
  return frame
    .split(RECORD_SEPARATOR)
    .filter((part) => part.length > 0)
    .flatMap((part) => {
      try {
        const value = JSON.parse(part) as unknown;
        return value && typeof value === 'object' ? [value as Record<string, unknown>] : [];
      } catch {
        return [];
      }
    });
}

export class NotificationSocket {
  private socket: WebSocket | null = null;
  private attempt = 0;
  private stopped = true;
  private handshakeDone = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private status: SocketStatus = 'idle';
  private readonly createSocket: (url: string) => WebSocket;
  private readonly baseUrl: string;
  private readonly setTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly clearTimer: (id: ReturnType<typeof setTimeout>) => void;

  constructor(
    private readonly handlers: NotificationSocketHandlers,
    private readonly deps: NotificationSocketDeps,
  ) {
    this.createSocket = deps.createSocket ?? ((url) => new WebSocket(url));
    this.baseUrl = deps.baseUrl ?? API_BASE_URL;
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id));
  }

  get currentStatus(): SocketStatus {
    return this.status;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.attempt = 0;
    void this.open();
  }

  /** Closes the connection for good (sign-out, unmount). */
  stop(): void {
    this.stopped = true;
    this.clearRetry();
    this.stopPing();
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState <= 1) socket.close(1000, 'client stopped');
    this.setStatus('stopped');
  }

  /** Reconnects now if the connection is down (tab visible again, network back). */
  reconnectNow(): void {
    if (this.stopped || this.status === 'live' || this.status === 'connecting') return;
    this.clearRetry();
    this.attempt = 0;
    void this.open();
  }

  private setStatus(status: SocketStatus): void {
    this.status = status;
    this.handlers.onStatus?.(status);
  }

  private async open(): Promise<void> {
    if (this.stopped) return;
    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');
    let ticket: RealtimeTicket;
    try {
      ticket = await this.deps.getTicket();
    } catch {
      this.scheduleReconnect();
      return;
    }
    if (this.stopped) return;

    let socket: WebSocket;
    try {
      socket = this.createSocket(hubUrl(this.baseUrl, ticket.hubPath, ticket.ticket));
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    this.handshakeDone = false;

    socket.onopen = () => {
      socket.send(JSON.stringify({ protocol: 'json', version: 1 }) + RECORD_SEPARATOR);
    };
    socket.onmessage = (event: MessageEvent) => {
      if (typeof event.data === 'string') this.handleFrame(event.data);
    };
    socket.onerror = () => {
      // onclose follows and handles the reconnect.
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.stopPing();
      if (!this.stopped) this.scheduleReconnect();
    };
  }

  private handleFrame(frame: string): void {
    for (const record of parseRecords(frame)) {
      if (!this.handshakeDone) {
        // The first record answers the handshake: {} or {"error": "..."}.
        if (typeof record.error === 'string') {
          this.socket?.close();
          return;
        }
        this.handshakeDone = true;
        this.attempt = 0;
        this.startPing();
        this.setStatus('live');
        this.handlers.onConnected?.();
        continue;
      }
      const type = record.type;
      if (type === 1) {
        const target = record.target;
        const args = Array.isArray(record.arguments) ? record.arguments : [];
        if (target === 'notification' && args[0] && typeof args[0] === 'object') {
          this.handlers.onNotification(args[0] as ServerNotification, typeof args[1] === 'number' ? args[1] : 0);
        } else if (target === 'unreadCount' && typeof args[0] === 'number') {
          this.handlers.onUnreadCount(args[0]);
        }
      } else if (type === 7) {
        // The server is closing the connection; onclose reconnects if allowed.
        this.socket?.close();
      }
      // type 6 is a ping: nothing to do.
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.socket?.readyState === 1) this.socket.send(JSON.stringify({ type: 6 }) + RECORD_SEPARATOR);
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  private clearRetry(): void {
    if (this.retryTimer) this.clearTimer(this.retryTimer);
    this.retryTimer = null;
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const delay = RECONNECT_DELAYS_MS[Math.min(this.attempt, RECONNECT_DELAYS_MS.length - 1)];
    this.attempt += 1;
    this.setStatus('reconnecting');
    this.clearRetry();
    this.retryTimer = this.setTimer(() => {
      this.retryTimer = null;
      void this.open();
    }, delay);
  }
}
