import { describe, expect, it, vi } from 'vitest';
import { dayLabel, mergeById, safeAppLink, type ServerNotification } from '@/services/notificationsApi';
import { hubUrl, NotificationSocket, parseRecords } from '@/services/notificationSocket';

const RS = '\u001e';

/** A stand-in WebSocket that records what was sent and lets the test push frames. */
class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  push(...records: unknown[]) {
    this.onmessage?.({ data: records.map((r) => JSON.stringify(r) + RS).join('') });
  }
}

const notification = (id: string): ServerNotification => ({
  id, category: 'social', eventType: 'post_published', severity: 'success', title: 'Post published', message: 'Live.',
  platform: 'facebook', businessId: null, businessName: null, relatedEntityType: null, relatedEntityId: null, link: '/facebook',
  isRead: false, createdAtUtc: '2026-12-23T10:00:00Z', readAtUtc: null,
});

async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

function setup(getTicket = vi.fn(async () => ({ ticket: 'tkt/1+', expiresInSeconds: 60, hubPath: '/hubs/notifications' }))) {
  FakeSocket.instances = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const handlers = { onNotification: vi.fn(), onUnreadCount: vi.fn(), onConnected: vi.fn(), onStatus: vi.fn() };
  const client = new NotificationSocket(handlers, {
    getTicket,
    baseUrl: 'https://api.luma.test',
    createSocket: (url) => new FakeSocket(url) as unknown as WebSocket,
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: () => undefined,
  });
  return { client, handlers, timers, getTicket };
}

describe('notification socket', () => {
  it('builds a wss address with an encoded ticket and never the access token', () => {
    expect(hubUrl('https://api.luma.test/', '/hubs/notifications', 'a+b/c')).toBe('wss://api.luma.test/hubs/notifications?ticket=a%2Bb%2Fc');
    expect(hubUrl('http://localhost:5066', '/hubs/notifications', 't')).toBe('ws://localhost:5066/hubs/notifications?ticket=t');
  });

  it('parses several records in one frame and skips broken ones', () => {
    expect(parseRecords(`{"type":6}${RS}not json${RS}{"type":1,"target":"x"}${RS}`)).toEqual([{ type: 6 }, { type: 1, target: 'x' }]);
  });

  it('handshakes, delivers notifications and unread counts, and reports live status', async () => {
    const { client, handlers } = setup();
    client.start();
    await flush();
    const socket = FakeSocket.instances[0];
    expect(socket.url).toBe('wss://api.luma.test/hubs/notifications?ticket=tkt%2F1%2B');
    socket.open();
    expect(socket.sent[0]).toBe(`{"protocol":"json","version":1}${RS}`);

    socket.push({});
    expect(handlers.onConnected).toHaveBeenCalledTimes(1);
    expect(client.currentStatus).toBe('live');

    socket.push({ type: 1, target: 'notification', arguments: [notification('n1'), 3] }, { type: 6 });
    expect(handlers.onNotification).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1' }), 3);
    socket.push({ type: 1, target: 'unreadCount', arguments: [0] });
    expect(handlers.onUnreadCount).toHaveBeenCalledWith(0);
    // Unknown targets are ignored.
    socket.push({ type: 1, target: 'somethingElse', arguments: [1] });
    expect(handlers.onUnreadCount).toHaveBeenCalledTimes(1);
    client.stop();
  });

  it('reconnects with a fresh ticket after the connection drops, and fetches what was missed', async () => {
    const { client, handlers, timers, getTicket } = setup();
    client.start();
    await flush();
    FakeSocket.instances[0].open();
    FakeSocket.instances[0].push({});
    FakeSocket.instances[0].close();
    expect(client.currentStatus).toBe('reconnecting');
    expect(timers).toHaveLength(1);

    timers[0].fn();
    await flush();
    expect(getTicket).toHaveBeenCalledTimes(2);
    const second = FakeSocket.instances[1];
    second.open();
    second.push({});
    expect(handlers.onConnected).toHaveBeenCalledTimes(2);
    client.stop();
  });

  it('backs off when the ticket cannot be fetched, and stops for good on stop()', async () => {
    const failing = vi.fn(async () => {
      throw new Error('offline');
    });
    const { client, timers } = setup(failing as never);
    client.start();
    await flush();
    timers[0].fn();
    await flush();
    timers[1].fn();
    await flush();
    expect(timers.map((t) => t.ms)).toEqual([0, 2000, 5000]);
    client.stop();
    expect(client.currentStatus).toBe('stopped');
    const before = failing.mock.calls.length;
    timers[2].fn();
    await flush();
    expect(failing.mock.calls.length).toBe(before);
  });

  it('closes on a handshake error instead of treating it as live', async () => {
    const { client, handlers } = setup();
    client.start();
    await flush();
    const socket = FakeSocket.instances[0];
    socket.open();
    socket.push({ error: 'Unauthorized' });
    expect(handlers.onConnected).not.toHaveBeenCalled();
    expect(socket.readyState).toBe(3);
    client.stop();
  });
});

describe('notification helpers', () => {
  it('only follows app links', () => {
    expect(safeAppLink('/billing')).toBe('/billing');
    expect(safeAppLink('https://evil.example')).toBeNull();
    expect(safeAppLink('//evil.example')).toBeNull();
    expect(safeAppLink('/\\evil')).toBeNull();
    expect(safeAppLink(null)).toBeNull();
  });

  it('merges pages without duplicates', () => {
    const a = [{ id: '1' }, { id: '2' }];
    expect(mergeById(a, [{ id: '2' }, { id: '3' }])).toEqual([{ id: '1' }, { id: '2' }, { id: '3' }]);
    expect(mergeById(a, [{ id: '0' }, { id: '1' }], 'start')).toEqual([{ id: '0' }, { id: '1' }, { id: '2' }]);
  });

  it('labels days for grouping', () => {
    const now = new Date(2026, 11, 23, 15, 0);
    expect(dayLabel(new Date(2026, 11, 23, 9, 0).toISOString(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 22, 23, 0).toISOString(), now)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 11, 1, 12, 0).toISOString(), now)).not.toMatch(/Today|Yesterday/);
  });
});
