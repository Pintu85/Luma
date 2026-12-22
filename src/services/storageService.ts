const PREFIX = 'luma:';

export const STORAGE_KEYS = {
  businesses: 'businesses',
  activeBusiness: 'activeBusiness',
  posts: 'posts',
  reels: 'reels',
  notifications: 'notifications',
  settings: 'settings',
  chat: 'chat',
  session: 'session',
  dataMode: 'dataMode',
} as const;

const RELATIVE_DATE = /^@([+-])(\d+)([dhm])(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/;

function resolveRelativeDate(token: string): string | null {
  const match = RELATIVE_DATE.exec(token);
  if (!match) return null;
  const [, sign, amountRaw, unit, hours, minutes, seconds] = match;
  const amount = Number(amountRaw) * (sign === '-' ? -1 : 1);
  const date = new Date();

  if (unit === 'd') {
    date.setDate(date.getDate() + amount);
  } else if (unit === 'h') {
    date.setHours(date.getHours() + amount);
  } else {
    date.setMinutes(date.getMinutes() + amount);
  }

  if (hours !== undefined) {
    date.setHours(Number(hours), Number(minutes), Number(seconds ?? 0), 0);
  }
  return date.toISOString();
}

/**
 * Seed JSON stores friendly tokens such as "@+2dT11:00" instead of fixed dates.
 * On first load they become real ISO dates, so the demo stays current on any day.
 */
export function hydrateRelativeDates<T>(value: T): T {
  if (typeof value === 'string') {
    const resolved = value.startsWith('@') ? resolveRelativeDate(value) : null;
    return (resolved ?? value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => hydrateRelativeDates(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = hydrateRelativeDates(item);
    }
    return result as T;
  }
  return value;
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): void {
  window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore storage access errors
  }
}

/** Reads saved data, or hydrates, saves and returns the seed data on first use. */
export function readSeed<T>(key: string, seed: T): T {
  const existing = readStorage<T | null>(key, null);
  if (existing !== null) return existing;
  const fresh = hydrateRelativeDates(seed);
  try {
    writeStorage(key, fresh);
  } catch {
    // The seed is still returned even if storage is unavailable or full.
  }
  return fresh;
}

export function hasStoredSession(): boolean {
  try {
    return (
      window.localStorage.getItem(PREFIX + STORAGE_KEYS.session) === 'active' ||
      window.sessionStorage.getItem(PREFIX + STORAGE_KEYS.session) === 'active'
    );
  } catch {
    return false;
  }
}

export function createStoredSession(remember: boolean): void {
  try {
    clearStoredSession();
    const target = remember ? window.localStorage : window.sessionStorage;
    target.setItem(PREFIX + STORAGE_KEYS.session, 'active');
  } catch {
    // Session still lives in memory for this tab.
  }
}

export function clearStoredSession(): void {
  try {
    window.localStorage.removeItem(PREFIX + STORAGE_KEYS.session);
    window.sessionStorage.removeItem(PREFIX + STORAGE_KEYS.session);
  } catch {
    // ignore
  }
}

/** Removes demo content and preferences, but keeps the signed-in session. */
export function clearWorkspaceStorage(): void {
  for (const key of Object.values(STORAGE_KEYS)) {
    if (key === 'session') continue;
    removeStorage(key);
  }
  removeStorage('ui:sidebarCollapsed');
}
