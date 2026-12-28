import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  GripVertical,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FacebookGlyph } from '@/components/ui/FacebookGlyph';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { StatusBadge } from '@/components/ui/Badge';
import { InstagramPreviewCard } from '@/components/creative/InstagramPreviewCard';
import { ReelPlayer } from '@/components/creative/ReelPlayer';
import {
  REEL_COVER_GRADIENTS,
  DEFAULT_DESIGN,
} from '@/lib/constants';
import {
  addDays,
  cn,
  errorMessage,
  formatDate,
  formatDateShort,
  formatDateTime,
  formatTime,
  fromDateTimeLocal,
  getMonthGrid,
  isSameDay,
  startOfDay,
  startOfWeek,
  toDateInput,
  toDateTimeLocal,
  uid,
} from '@/lib/utils';
import {
  cancelFacebookSchedule,
  getFacebookPosts,
  retryFacebookSchedule,
  updateFacebookSchedule,
  type FacebookContentType,
  type FacebookSchedule,
} from '@/services/facebookApi';
import {
  calendarConfig,
  getCalendarEvents,
  groupEventsByDate,
} from '@/services/calendarService';
import { useAppStore } from '@/store/useAppStore';
import type { CalendarEvent, ContentKind, ContentPost, ContentStatus, Reel } from '@/types';

type ViewMode = 'month' | 'week';
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateAtTime(date: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const next = startOfDay(date);
  next.setHours(Number.isFinite(hours) ? hours : 10, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  return next;
}

function chipClass(event: CalendarEvent): string {
  if (event.status === 'published') {
    return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200';
  }
  if (event.kind === 'reel') {
    return 'border-amber-500/25 bg-amber-500/12 text-amber-900 hover:bg-amber-500/20 dark:text-amber-200';
  }
  return 'border-brand-500/25 bg-brand-500/10 text-brand-800 hover:bg-brand-500/20 dark:text-brand-100';
}

function visibleDays(weekStartsOn: 'monday' | 'sunday'): number[] {
  return weekStartsOn === 'monday' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
}

interface AddPayload {
  kind: ContentKind;
  title: string;
  dateIso: string;
}

interface AddContentModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate: Date | null;
  businessName: string;
  onSubmit: (payload: AddPayload) => boolean;
}

function AddContentModal({ open, onClose, defaultDate, businessName, onSubmit }: AddContentModalProps) {
  const [kind, setKind] = useState<ContentKind>('post');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState(calendarConfig.defaultTime);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const base = defaultDate ? startOfDay(defaultDate) : startOfDay(new Date());
    let candidate = dateAtTime(base, calendarConfig.defaultTime);
    if (candidate.getTime() <= Date.now()) candidate = dateAtTime(addDays(new Date(), 1), calendarConfig.defaultTime);
    setKind('post');
    setTitle('');
    setDate(toDateInput(candidate));
    setTime(`${String(candidate.getHours()).padStart(2, '0')}:${String(candidate.getMinutes()).padStart(2, '0')}`);
    setError('');
  }, [open, defaultDate]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError('Add a title with at least 3 characters.');
      return;
    }
    if (!date) {
      setError('Choose a date.');
      return;
    }
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes] = time.split(':').map(Number);
    const target = new Date(year, month - 1, day, hours, minutes, 0, 0);
    if (Number.isNaN(target.getTime())) {
      setError('That date or time does not look right.');
      return;
    }
    if (target.getTime() <= Date.now()) {
      setError('Choose a future date and time so it can be scheduled.');
      return;
    }
    const ok = onSubmit({ kind, title: title.trim(), dateIso: target.toISOString() });
    if (!ok) setError('Could not save this item. Check your browser storage and try again.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add content to the calendar"
      description={`Schedules a placeholder for ${businessName}. You can add copy, scenes and design later.`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-calendar-form">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />Add to calendar
          </Button>
        </>
      }
    >
      <form id="add-calendar-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <span className="label">Content type</span>
          <div className="grid grid-cols-2 gap-2">
            {(['post', 'reel'] as ContentKind[]).map((item) => {
              const Icon = item === 'post' ? ImageIcon : Film;
              const active = kind === item;
              return (
                <button key={item} type="button" onClick={() => setKind(item)} aria-pressed={active} className={cn('flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', active ? 'border-brand-300 bg-brand-50/60 text-brand-800 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:text-brand-100 dark:ring-brand-500/40' : 'border-line bg-surface text-muted hover:text-ink')}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item === 'post' ? 'Instagram Post' : 'Instagram Reel'}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <label htmlFor="calendar-title" className="label">Title <span className="text-rose-500">*</span></label>
          <input id="calendar-title" value={title} onChange={(event) => { setTitle(event.target.value); if (error) setError(''); }} maxLength={70} placeholder={kind === 'post' ? 'e.g. Weekend offer announcement' : 'e.g. Behind-the-scenes Reel'} className={cn('input', error && !title.trim() && 'input-error')} autoFocus />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="calendar-date" className="label">Date <span className="text-rose-500">*</span></label>
            <input id="calendar-date" type="date" value={date} onChange={(event) => { setDate(event.target.value); if (error) setError(''); }} className="input" />
          </div>
          <div>
            <label htmlFor="calendar-time" className="label">Time</label>
            <Select id="calendar-time" value={time} onChange={(event) => { setTime(event.target.value); if (error) setError(''); }}>
              {Array.from(new Set([time, ...calendarConfig.timeSlots])).sort().map((slot) => (
                <option key={slot} value={slot}>{formatTime(dateAtTime(new Date(), slot).toISOString())}</option>
              ))}
            </Select>
          </div>
        </div>
        {error ? (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>
        ) : (
          <p className="flex items-start gap-2 rounded-xl bg-brand-50/70 px-3.5 py-3 text-xs leading-relaxed text-brand-900 dark:bg-brand-500/10 dark:text-brand-100">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
            The new item appears on the calendar as scheduled. Open it from the library or by clicking it here to add the full content.
          </p>
        )}
      </form>
    </Modal>
  );
}

export function CalendarPage() {
  const navigate = useNavigate();
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const weekStartsOn = useAppStore((state) => state.settings.business.weekStartsOn);
  const savePost = useAppStore((state) => state.savePost);
  const saveReel = useAppStore((state) => state.saveReel);
  const reschedulePost = useAppStore((state) => state.reschedulePost);
  const rescheduleReel = useAppStore((state) => state.rescheduleReel);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const toast = useAppStore((state) => state.toast);

  const today = new Date();
  const [view, setView] = useState<ViewMode>('month');
  const [cursor, setCursor] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [typeFilter, setTypeFilter] = useState<'all' | ContentKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'instagram' | 'facebook'>('all');
  const [fbSchedules, setFbSchedules] = useState<FacebookSchedule[]>([]);
  const [fbLoading, setFbLoading] = useState(false);
  const [fbError, setFbError] = useState('');
  const [fbBusyId, setFbBusyId] = useState<string | null>(null);
  const [fbEditTarget, setFbEditTarget] = useState<FacebookSchedule | null>(null);
  const [fbEditWhen, setFbEditWhen] = useState('');
  const [fbEditMessage, setFbEditMessage] = useState('');
  const [fbEditError, setFbEditError] = useState('');
  const [fbCancelTarget, setFbCancelTarget] = useState<FacebookSchedule | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addDate, setAddDate] = useState<Date | null>(null);

  const activeBusiness = businesses.find((business) => business.id === activeBusinessId) ?? businesses[0];

  const apiReal = authMode === 'api' && dataMode === 'real';
  const loadFacebookPosts = useCallback(async () => {
    if (!apiReal || !activeBusinessId) {
      setFbSchedules([]);
      return;
    }
    setFbLoading(true);
    try {
      const res = await getFacebookPosts(activeBusinessId);
      setFbSchedules(res.schedules);
      setFbError('');
    } catch (error) {
      setFbError(errorMessage(error) || 'Could not load Facebook posts.');
    } finally {
      setFbLoading(false);
    }
  }, [apiReal, activeBusinessId]);

  useEffect(() => {
    void loadFacebookPosts();
  }, [loadFacebookPosts]);

  const baseEvents = getCalendarEvents(posts, reels, activeBusinessId).filter((event) => {
    if (typeFilter !== 'all' && event.kind !== typeFilter) return false;
    if (statusFilter !== 'all' && event.status !== statusFilter) return false;
    // The local calendar holds Instagram/Luma content. Facebook scheduled posts are listed in their own panel.
    if (platformFilter === 'facebook') return false;
    return true;
  });

  const visibleFacebook = fbSchedules.filter((item) => {
    if (platformFilter === 'instagram') return false;
    if (typeFilter !== 'all') {
      const isReel = item.contentType === 'reel';
      if (typeFilter === 'reel' && !isReel) return false;
      if (typeFilter === 'post' && isReel) return false;
    }
    if (statusFilter !== 'all') {
      if (statusFilter === 'scheduled' && !['scheduled', 'publishing', 'failed'].includes(item.status)) return false;
      if (statusFilter === 'published' && item.status !== 'published') return false;
    }
    return true;
  });

  const openFbEdit = (item: FacebookSchedule) => {
    setFbEditTarget(item);
    setFbEditWhen(toDateTimeLocal(item.scheduledAtUtc));
    setFbEditMessage(item.message);
    setFbEditError('');
  };

  const saveFbEdit = async () => {
    if (!fbEditTarget) return;
    if (!fbEditWhen) {
      setFbEditError('Choose a date and time.');
      return;
    }
    const date = new Date(fbEditWhen);
    if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
      setFbEditError('Choose a future date and time.');
      return;
    }
    setFbBusyId(fbEditTarget.id);
    try {
      await updateFacebookSchedule(fbEditTarget.id, {
        scheduledAtUtc: fromDateTimeLocal(fbEditWhen),
        message: fbEditMessage,
        contentType: fbEditTarget.contentType as FacebookContentType,
        mediaUrls: fbEditTarget.mediaUrls,
      });
      toast('Facebook schedule updated.', 'success');
      setFbEditTarget(null);
      await loadFacebookPosts();
    } catch (error) {
      setFbEditError(errorMessage(error) || 'Could not update this schedule.');
    } finally {
      setFbBusyId(null);
    }
  };

  const confirmFbCancel = async () => {
    if (!fbCancelTarget) return;
    setFbBusyId(fbCancelTarget.id);
    try {
      await cancelFacebookSchedule(fbCancelTarget.id);
      toast('Facebook scheduled post cancelled.', 'success');
      setFbCancelTarget(null);
      await loadFacebookPosts();
    } catch (error) {
      toast(errorMessage(error) || 'Could not cancel this schedule.', 'error');
    } finally {
      setFbBusyId(null);
    }
  };

  const retryFb = async (item: FacebookSchedule) => {
    setFbBusyId(item.id);
    try {
      await retryFacebookSchedule(item.id);
      toast(`Retry queued for "${item.pageName}". The worker will publish it shortly.`, 'success');
      await loadFacebookPosts();
    } catch (error) {
      toast(errorMessage(error) || 'Could not retry this post.', 'error');
    } finally {
      setFbBusyId(null);
    }
  };
  const grouped = groupEventsByDate(baseEvents);
  const days = visibleDays(weekStartsOn);

  const monthGrid = getMonthGrid(cursor.getFullYear(), cursor.getMonth(), weekStartsOn);
  const weekStart = startOfWeek(cursor, weekStartsOn);
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const isMonthView = view === 'month';
  const periodLabel = isMonthView
    ? formatDate(new Date(cursor.getFullYear(), cursor.getMonth(), 1).toISOString(), { month: 'long', year: 'numeric' })
    : `${formatDate(weekDays[0].toISOString(), { month: 'short', day: 'numeric' })} – ${formatDate(weekDays[6].toISOString(), { month: 'short', day: 'numeric', year: 'numeric' })}`;

  const selectedItem = selectedEvent ? ([...posts, ...reels].find((item) => item.id === selectedEvent.contentId) ?? null) : null;
  const selectedBusiness = selectedEvent ? businesses.find((business) => business.id === selectedEvent.businessId) ?? activeBusiness : activeBusiness;
  const draggingEvent = draggedId ? baseEvents.find((event) => event.contentId === draggedId) ?? null : null;

  const step = (direction: number) => {
    if (isMonthView) setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + direction, 1));
    else setCursor(addDays(cursor, direction * 7));
  };
  const goToday = () => setCursor(new Date(today.getFullYear(), today.getMonth(), isMonthView ? 1 : today.getDate()));

  const changeView = (next: ViewMode) => {
    setView(next);
    if (next === 'week') setCursor(startOfDay(cursor.getMonth() === today.getMonth() && cursor.getFullYear() === today.getFullYear() ? today : cursor));
    else setCursor(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
  };

  const openAdd = (date: Date | null) => {
    setAddDate(date);
    setAddOpen(true);
  };

  const handleAdd = ({ kind, title, dateIso }: AddPayload): boolean => {
    if (!activeBusiness) return false;
    const now = new Date().toISOString();
    let ok = false;
    if (kind === 'post') {
      const post: ContentPost = {
        id: uid('post'),
        type: 'post',
        businessId: activeBusiness.id,
        title,
        topic: title,
        category: 'Announcement',
        audience: activeBusiness.targetAudience,
        tone: 'Friendly',
        objective: 'Engagement',
        caption: '',
        hashtags: [],
        headline: title,
        cta: '',
        design: {
          ...DEFAULT_DESIGN,
          overlayTitle: title,
          overlayBody: 'Scheduled from your calendar. Open this post to add AI copy and finish the design.',
          overlayCta: 'Save the date',
        },
        status: 'scheduled',
        scheduledAt: dateIso,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      ok = savePost(post);
    } else {
      const reel: Reel = {
        id: uid('reel'),
        type: 'reel',
        businessId: activeBusiness.id,
        title,
        topic: title,
        category: 'Announcement',
        duration: 30,
        style: 'Promotional',
        hook: title,
        scenes: [],
        voiceover: '',
        caption: '',
        hashtags: [],
        music: '',
        cta: '',
        media: [],
        coverGradient: REEL_COVER_GRADIENTS[0].value,
        status: 'scheduled',
        scheduledAt: dateIso,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      ok = saveReel(reel);
    }
    if (ok) {
      toast(`${kind === 'post' ? 'Post' : 'Reel'} "${title}" added for ${formatDateTime(dateIso)}.`, 'success');
      setAddOpen(false);
      setCursor(new Date(new Date(dateIso).getFullYear(), new Date(dateIso).getMonth(), 1));
      if (view === 'week') setCursor(startOfDay(new Date(dateIso)));
    }
    return ok;
  };

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, item: CalendarEvent) => {
    if (item.status !== 'scheduled') {
      event.preventDefault();
      return;
    }
    setDraggedId(item.contentId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify({ id: item.contentId, kind: item.kind }));
  };

  const handleDropOnDay = (event: DragEvent<HTMLDivElement>, targetDate: Date) => {
    event.preventDefault();
    const payload = event.dataTransfer.getData('text/plain');
    setDragOverKey(null);
    setDraggedId(null);
    if (!payload) return;
    try {
      const parsed = JSON.parse(payload) as { id: string; kind: ContentKind };
      const original = getCalendarEvents(posts, reels).find((item) => item.contentId === parsed.id);
      if (!original || original.status !== 'scheduled') {
        toast('Only scheduled content can be moved.', 'info');
        return;
      }
      const ok = parsed.kind === 'post' ? reschedulePost(parsed.id, targetDate) : rescheduleReel(parsed.id, targetDate);
      if (ok) toast(`Moved "${original.title}" to ${formatDateShort(targetDate.toISOString())}.`, 'success');
    } catch {
      toast('Could not move that item. Try again.', 'error');
    }
  };

  const eventChip = (item: CalendarEvent, compact: boolean) => {
    const draggable = item.status === 'scheduled';
    return (
      <button
        key={item.id}
        type="button"
        draggable={draggable}
        onDragStart={(event) => handleDragStart(event, item)}
        onDragEnd={() => { setDraggedId(null); setDragOverKey(null); }}
        onClick={() => setSelectedEvent(item)}
        title={`${item.title} · ${formatTime(item.date)} · ${item.status === 'scheduled' ? 'Drag to reschedule' : 'Published'}`}
        className={cn(
          'flex w-full items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left text-[10.5px] font-semibold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
          compact ? 'text-[10px]' : 'px-2 py-1.5 text-[11.5px]',
          chipClass(item),
          draggable && 'cursor-grab active:cursor-grabbing',
          draggedId === item.contentId && 'opacity-40',
        )}
      >
        {draggable && <GripVertical className="hidden h-3 w-3 shrink-0 opacity-50 sm:block" aria-hidden="true" />}
        {item.kind === 'post' ? <ImageIcon className="h-3 w-3 shrink-0" aria-hidden="true" /> : <Film className="h-3 w-3 shrink-0" aria-hidden="true" />}
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
        {!compact && <span className="shrink-0 text-[10px] font-bold opacity-70">{formatTime(item.date)}</span>}
      </button>
    );
  };

  const dayCell = (date: Date, mode: ViewMode) => {
    const key = toDateInput(date);
    const dayEvents = grouped[key] ?? [];
    const isToday = isSameDay(date, today);
    const outOfMonth = mode === 'month' && date.getMonth() !== cursor.getMonth();
    const isDragOver = dragOverKey === key && Boolean(draggingEvent);
    const canDrop = Boolean(draggingEvent);
    const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
      if (!canDrop) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (dragOverKey !== key) setDragOverKey(key);
    };

    return (
      <div
        key={key}
        onDragOver={handleDragOver}
        onDrop={(event) => handleDropOnDay(event, date)}
        className={cn(
          'group relative flex flex-col border-b border-r border-line p-1.5 transition-colors sm:p-2 [&:nth-child(7n)]:border-r-0',
          mode === 'month' ? 'min-h-[116px] sm:min-h-[128px]' : 'min-h-[360px] border-b-0',
          outOfMonth && 'bg-surface2/40',
          isDragOver && 'bg-brand-50 ring-2 ring-inset ring-brand-400 dark:bg-brand-500/10',
        )}
      >
        <div className="mb-1 flex items-center justify-between gap-1">
          <span
            className={cn(
              'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11.5px] font-bold tabular-nums',
              isToday ? 'bg-brand-600 text-white shadow-glow' : outOfMonth ? 'text-muted/50' : 'text-ink',
            )}
            title={formatDate(date.toISOString(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          >
            {date.getDate()}
          </span>
          {mode === 'month' ? (
            <button
              type="button"
              onClick={() => openAdd(date)}
              className="flex h-6 w-6 items-center justify-center rounded-lg text-muted/50 transition hover:bg-brand-500/10 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              aria-label={`Add content on ${formatDate(date.toISOString(), { month: 'long', day: 'numeric' })}`}
              title="Add content to this day"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAdd(date)}
              className="flex h-6 w-6 items-center justify-center rounded-lg text-muted transition hover:bg-brand-500/10 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30"
              aria-label={`Add content on ${formatDate(date.toISOString(), { month: 'long', day: 'numeric' })}`}
              title="Add content to this day"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className={cn('scroll-thin flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto', mode === 'month' ? 'max-h-[86px]' : 'max-h-none')}>
          {dayEvents.map((item) => eventChip(item, mode === 'month'))}
          {dayEvents.length === 0 && mode === 'week' && (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line/80 px-2 py-6 text-center text-[11px] leading-relaxed text-muted/80">
              {isDragOver ? 'Drop to move here' : 'Nothing planned yet'}
            </div>
          )}
        </div>

        {mode === 'week' && (
          <button
            type="button"
            onClick={() => openAdd(date)}
            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-line py-2 text-[11px] font-bold text-muted transition hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:hover:bg-white/[0.03]"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />Add content
          </button>
        )}
      </div>
    );
  };

  if (!activeBusiness) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }

  return (
    <div>
      <PageHeader
        eyebrow="Planning"
        icon={CalendarDays}
        title="Social Media Calendar"
        description={`Plan and move content for ${activeBusiness.name}. Drag any scheduled post or Reel to a new day to reschedule it.`}
        actions={
          <Button onClick={() => openAdd(null)}>
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />Add content
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-soft">
            <button type="button" onClick={() => step(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25" aria-label={isMonthView ? 'Previous month' : 'Previous week'}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={goToday} className="rounded-lg px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-ink/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25">Today</button>
            <button type="button" onClick={() => step(1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25" aria-label={isMonthView ? 'Next month' : 'Next week'}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="ml-1 text-[15px] font-extrabold tracking-tight text-ink sm:text-[17px]">{periodLabel}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-soft" role="group" aria-label="Calendar view">
            {(['month', 'week'] as ViewMode[]).map((item) => (
              <button key={item} type="button" onClick={() => changeView(item)} aria-pressed={view === item} className={cn('rounded-lg px-3.5 py-1.5 text-xs font-bold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', view === item ? 'bg-ink text-canvas shadow-soft' : 'text-muted hover:text-ink')}>
                {item}
              </button>
            ))}
          </div>
          <Select value={platformFilter} onChange={(event) => setPlatformFilter(event.target.value as 'all' | 'instagram' | 'facebook')} wrapperClassName="w-[146px]" className="h-9 py-0 text-xs font-semibold" aria-label="Filter by platform">
            <option value="all">All platforms</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
          </Select>
          <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as 'all' | ContentKind)} wrapperClassName="w-[136px]" className="h-9 py-0 text-xs font-semibold" aria-label="Filter by content type">
            <option value="all">All types</option>
            <option value="post">Posts only</option>
            <option value="reel">Reels only</option>
          </Select>
          <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | ContentStatus)} wrapperClassName="w-[146px]" className="h-9 py-0 text-xs font-semibold" aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="published">Published</option>
          </Select>
        </div>
      </div>

      {baseEvents.length === 0 && (
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-[13px] leading-relaxed text-muted shadow-soft">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
          <span>No content matches this view and its filters. Use the <span className="font-semibold text-ink">+</span> button on any day or choose <span className="font-semibold text-ink">Add content</span> to schedule something new.</span>
        </div>
      )}

      {/* Calendar */}
      <div className="scroll-thin overflow-x-auto rounded-2xl border border-line bg-surface shadow-soft">
        <div className="min-w-[840px]">
          <div className="grid grid-cols-7 border-b border-line bg-surface2/60">
            {days.map((day, index) => (
              <div key={day} className={cn('px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted', index === 0 && 'rounded-tl-2xl', index === 6 && 'rounded-tr-2xl')}>
                {isMonthView ? DAY_LABELS[day] : `${DAY_LABELS[day]} ${formatDate(weekDays[index].toISOString(), { day: 'numeric', month: 'short' })}`}
              </div>
            ))}
          </div>

          {isMonthView ? (
            <div className="grid grid-cols-7">{monthGrid.map((date) => dayCell(date, 'month'))}</div>
          ) : (
            <div className="grid grid-cols-7">{weekDays.map((date) => dayCell(date, 'week'))}</div>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] font-medium text-muted">
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-md border border-brand-500/30 bg-brand-500/15" aria-hidden="true" />Scheduled post</span>
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-md border border-amber-500/30 bg-amber-500/20" aria-hidden="true" />Scheduled Reel</span>
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-md border border-emerald-500/30 bg-emerald-500/15" aria-hidden="true" />Published</span>
        <span className="inline-flex items-center gap-1.5"><GripVertical className="h-3.5 w-3.5" aria-hidden="true" />Drag scheduled items to another day to move them. Time of day stays the same.</span>
      </div>

      {/* Facebook scheduled, published and failed posts */}
      {platformFilter !== 'instagram' && apiReal && (
        <section className="card mt-5 p-5 sm:p-6" aria-label="Facebook scheduled and published posts">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <FacebookGlyph className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink sm:text-[17px]">Facebook Page posts</h2>
                <p className="mt-1 text-[13px] text-muted">Scheduled, published and failed Facebook posts for {activeBusiness.name}. A background worker publishes due posts.</p>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void loadFacebookPosts()} loading={fbLoading}>
              {!fbLoading && <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}Refresh
            </Button>
          </div>

          {fbError && (
            <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{fbError}</p>
          )}

          {fbLoading && visibleFacebook.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">Loading Facebook posts…</p>
          ) : visibleFacebook.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              No Facebook posts match this view. Choose Facebook Pages in the AI Post Creator or AI Reel Creator to publish or schedule.
            </p>
          ) : (
            <div className="space-y-2.5">
              {visibleFacebook.map((item) => {
                const canEdit = item.status === 'scheduled' || item.status === 'failed';
                const isBusy = fbBusyId === item.id;
                const statusTone =
                  item.status === 'published'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : item.status === 'failed'
                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : item.status === 'cancelled'
                        ? 'bg-ink/[0.06] text-muted'
                        : 'bg-amber-500/10 text-amber-800 dark:text-amber-200';
                return (
                  <div key={item.id} className="rounded-2xl border border-line bg-surface2/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13.5px] font-bold text-ink">Facebook - {item.pageName}</span>
                          <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-blue-700 dark:text-blue-300">
                            {item.contentType === 'reel' ? 'Reel' : item.contentType === 'multi_image' ? 'Multiple images' : item.contentType.replace('_', ' ')}
                          </span>
                          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em]', statusTone)}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{item.status}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink">{item.message || '(no caption)'}</p>
                        <div className="mt-1.5 text-[11.5px] text-muted">
                          {item.status === 'published' && item.publishedAtUtc
                            ? `Published ${formatDateTime(item.publishedAtUtc)}`
                            : `Scheduled for ${formatDateTime(item.scheduledAtUtc)}`}
                          {item.metaPostId ? ` · Meta ID ${item.metaPostId}` : ''}
                          {item.attempts > 0 ? ` · attempts: ${item.attempts}` : ''}
                        </div>
                        {item.errorMessage && (
                          <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{item.errorMessage}</p>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {item.status === 'failed' && (
                            <Button size="sm" onClick={() => void retryFb(item)} loading={isBusy}>
                              {!isBusy && <Rocket className="h-3.5 w-3.5" aria-hidden="true" />}Retry
                            </Button>
                          )}
                          <Button size="sm" variant="secondary" onClick={() => openFbEdit(item)} disabled={isBusy}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setFbCancelTarget(item)} disabled={isBusy}>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Facebook schedule edit modal */}
      <Modal
        open={Boolean(fbEditTarget)}
        onClose={() => { if (fbBusyId === null) setFbEditTarget(null); }}
        title="Edit Facebook schedule"
        description={fbEditTarget ? `Facebook - ${fbEditTarget.pageName} · ${fbEditTarget.contentType.replace('_', ' ')}` : undefined}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFbEditTarget(null)} disabled={fbBusyId !== null}>Close</Button>
            <Button onClick={() => void saveFbEdit()} loading={fbBusyId !== null}>Save changes</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="fb-schedule-when" className="label">Publish date and time</label>
            <input
              id="fb-schedule-when"
              type="datetime-local"
              className="input"
              value={fbEditWhen}
              min={toDateTimeLocal(new Date().toISOString())}
              onChange={(event) => { setFbEditWhen(event.target.value); if (fbEditError) setFbEditError(''); }}
            />
          </div>
          <div>
            <label htmlFor="fb-schedule-message" className="label">Caption</label>
            <textarea
              id="fb-schedule-message"
              className="input min-h-[120px] resize-y leading-relaxed"
              value={fbEditMessage}
              rows={4}
              maxLength={63206}
              onChange={(event) => { setFbEditMessage(event.target.value); if (fbEditError) setFbEditError(''); }}
            />
          </div>
          {fbEditError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{fbEditError}</p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(fbCancelTarget)}
        onClose={() => { if (fbBusyId === null) setFbCancelTarget(null); }}
        onConfirm={() => void confirmFbCancel()}
        loading={fbBusyId !== null}
        title={fbCancelTarget ? `Cancel the Facebook post for "${fbCancelTarget.pageName}"?` : 'Cancel scheduled post?'}
        description="The scheduled Facebook post will not be published. This cannot be undone."
        confirmLabel={fbBusyId !== null ? 'Cancelling…' : 'Cancel post'}
        cancelLabel="Keep scheduled"
      />

      {/* Preview modal */}
      <Modal
        open={Boolean(selectedEvent && selectedItem)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent ? `${selectedEvent.kind === 'post' ? 'Post' : 'Reel'} on the calendar` : 'Calendar item'}
        description={selectedEvent ? `${formatDateTime(selectedEvent.date)} · ${formatDate(selectedEvent.date, { weekday: 'long' })}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedEvent(null)}>Close</Button>
            {selectedItem && (
              <Button onClick={() => { const target = selectedItem; setSelectedEvent(null); navigate(target.type === 'post' ? `/post-creator?id=${target.id}` : `/reel-creator?id=${target.id}`); }}>
                <Pencil className="h-4 w-4" aria-hidden="true" />Edit {selectedItem.type === 'post' ? 'post' : 'Reel'}
              </Button>
            )}
          </>
        }
      >
        {selectedEvent && selectedItem && selectedBusiness && (
          <div className="mx-auto max-w-[420px]">
            {selectedItem.type === 'post' ? (
              <InstagramPreviewCard business={selectedBusiness} design={selectedItem.design} caption={selectedItem.caption} hashtags={selectedItem.hashtags} timestampLabel={`${selectedItem.status === 'published' ? 'Published' : 'Scheduled'} · ${formatDateTime(selectedItem.scheduledAt ?? selectedItem.publishedAt)}`} />
            ) : (
              <div className="space-y-4">
                <ReelPlayer reel={selectedItem} business={selectedBusiness} className="max-w-[280px]" />
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface2/50 px-4 py-3">
                  <span className="text-[13px] font-bold text-ink">{selectedItem.title}</span>
                  <StatusBadge status={selectedItem.status} />
                </div>
                <p className="px-1 text-xs leading-relaxed text-muted">
                  {selectedEvent.status === 'scheduled'
                    ? 'To move this Reel, close this preview and drag its card to another day on the calendar.'
                    : 'This content is already published, so it stays on its original date.'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <AddContentModal open={addOpen} onClose={() => setAddOpen(false)} defaultDate={addDate} businessName={activeBusiness.name} onSubmit={handleAdd} />
    </div>
  );
}
