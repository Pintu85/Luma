import calendarSeed from '@/data/calendar.json';
import type { CalendarConfig, CalendarEvent, ContentPost, ContentStatus, Reel } from '@/types';
import { formatTime, toDateInput } from '@/lib/utils';
import { getPost, savePosts, listPosts } from '@/services/postService';
import { getReel, saveReels, listReels } from '@/services/reelService';

export const calendarConfig = calendarSeed as CalendarConfig;

export function getCalendarEvents(posts: ContentPost[], reels: Reel[], businessId?: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  for (const post of posts) {
    if (post.status === 'draft') continue;
    const date = post.scheduledAt ?? post.publishedAt;
    if (!date) continue;
    if (businessId && post.businessId !== businessId) continue;
    events.push({
      id: post.id,
      contentId: post.id,
      kind: 'post',
      title: post.title,
      category: post.category,
      date,
      status: post.status,
      businessId: post.businessId,
    });
  }

  for (const reel of reels) {
    if (reel.status === 'draft') continue;
    const date = reel.scheduledAt ?? reel.publishedAt;
    if (!date) continue;
    if (businessId && reel.businessId !== businessId) continue;
    events.push({
      id: reel.id,
      contentId: reel.id,
      kind: 'reel',
      title: reel.title,
      category: reel.category,
      date,
      status: reel.status,
      businessId: reel.businessId,
    });
  }

  return events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

export function groupEventsByDate(events: CalendarEvent[]): Record<string, CalendarEvent[]> {
  const grouped: Record<string, CalendarEvent[]> = {};
  for (const event of events) {
    const key = toDateInput(new Date(event.date));
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(event);
  }
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }
  return grouped;
}

/**
 * Moves a scheduled item to a new date and keeps its current time of day.
 * Published items are locked and not changed here.
 */
export function rescheduleContent(kind: 'post' | 'reel', id: string, targetDate: Date): boolean {
  if (kind === 'post') {
    const post = getPost(id);
    if (!post || post.status !== 'scheduled' || !post.scheduledAt) return false;
    const current = new Date(post.scheduledAt);
    const next = new Date(targetDate);
    next.setHours(current.getHours(), current.getMinutes(), 0, 0);
    const updated: ContentPost = {
      ...post,
      scheduledAt: next.toISOString(),
      updatedAt: new Date().toISOString(),
    };
    savePosts(listPosts().map((item) => (item.id === id ? updated : item)));
    return true;
  }

  const reel = getReel(id);
  if (!reel || reel.status !== 'scheduled' || !reel.scheduledAt) return false;
  const current = new Date(reel.scheduledAt);
  const next = new Date(targetDate);
  next.setHours(current.getHours(), current.getMinutes(), 0, 0);
  const updated: Reel = {
    ...reel,
    scheduledAt: next.toISOString(),
    updatedAt: new Date().toISOString(),
  };
  saveReels(listReels().map((item) => (item.id === id ? updated : item)));
  return true;
}

export function describeEventTime(event: CalendarEvent): string {
  return formatTime(event.date);
}

export function statusLabelForCalendar(status: ContentStatus): string {
  if (status === 'published') return 'Published';
  if (status === 'scheduled') return 'Scheduled';
  return 'Draft';
}
