import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { WeekIcon } from '../components/icons/GlossyIcons';
import { GlassCard } from '../components/ui/GlassCard';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { usePlanner } from '../store/PlannerContext';
import { getEventsForDate } from '../store/selectors';
import type { CalendarEvent, EventCategory } from '../types/planner';
import {
  addDaysKey,
  getMonthGridDates,
  getWeekDates,
  parseLocalDateKey,
  toLocalDateKey,
} from '../utils/date';
import {
  EVENT_CATEGORY_META,
  parseQuickAddEvent,
} from '../utils/nlpEventParser';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAY_MONDAY_ORDER = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
] as const;

const GRID_START_HOUR = 7;
const GRID_END_HOUR = 22;
const HOURS = Array.from(
  { length: GRID_END_HOUR - GRID_START_HOUR + 1 },
  (_, idx) => GRID_START_HOUR + idx
);
const HOUR_HEIGHT = 46;
const TOTAL_GRID_HEIGHT = HOURS.length * HOUR_HEIGHT;

const SUGGESTION_CHIPS = [
  'dentist Tue 4pm',
  'pilates every Mon Wed 8am',
  'yoga Fri 6pm',
  'deep work Thu 10am',
  'coffee with Maya Sat 11am',
] as const;

const CATEGORY_FILTERS: Array<{
  id: 'all' | EventCategory;
  label: string;
  color?: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'health', label: 'Health', color: EVENT_CATEGORY_META.health.color },
  { id: 'study', label: 'Study', color: EVENT_CATEGORY_META.study.color },
  { id: 'work', label: 'Work', color: EVENT_CATEGORY_META.work.color },
  { id: 'personal', label: 'Personal', color: EVENT_CATEGORY_META.personal.color },
  { id: 'social', label: 'Social', color: EVENT_CATEGORY_META.social.color },
];

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(min-width: 768px)').matches;
    }
    return window.innerWidth >= 768;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  return isDesktop;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  } else if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(255, 122, 184, ${alpha})`;
}

function parseMinutesFromTime(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr ?? '9', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

function formatWeekRangeLabel(weekDates: Date[]): string {
  const start = weekDates[0];
  const end = weekDates[weekDates.length - 1];
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  const startMonth = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(start);
  const endMonth = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(end);

  if (sameMonth && sameYear) {
    return `${startMonth} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
  }
  if (sameYear) {
    return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${startMonth} ${start.getDate()}, ${start.getFullYear()} – ${endMonth} ${end.getDate()}, ${end.getFullYear()}`;
}

interface EventFormState {
  title: string;
  date: string;
  startTime: string;
  durationMin: number;
  category: EventCategory;
  location: string;
  isRecurring: boolean;
  daysOfWeek: number[];
}

export const MyWeekView: React.FC = () => {
  const { state, selectedDate, actions } = usePlanner();
  const isDesktop = useIsDesktop();
  const titleId = useId();
  const quickInputId = useId();

  const [view, setView] = useState<'week' | 'month'>('week');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(selectedDate);
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>(() => {
    const d = parseLocalDateKey(selectedDate);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const [quickText, setQuickText] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | EventCategory>('all');

  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Add / Edit Event Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formState, setFormState] = useState<EventFormState>({
    title: '',
    date: selectedDate,
    startTime: '09:00',
    durationMin: 60,
    category: 'personal',
    location: '',
    isRecurring: false,
    daysOfWeek: [parseLocalDateKey(selectedDate).getDay()],
  });
  const [formError, setFormError] = useState('');

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);

  const weekDates = useMemo(() => getWeekDates(anchorDateKey, 1), [anchorDateKey]);

  const monthDates = useMemo(
    () => getMonthGridDates(monthCursor.year, monthCursor.month, 1),
    [monthCursor.year, monthCursor.month]
  );

  const monthHeadingLabel = useMemo(() => {
    const d = new Date(monthCursor.year, monthCursor.month, 1, 12, 0, 0, 0);
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
    }).format(d);
  }, [monthCursor.year, monthCursor.month]);

  const headerSubtitle =
    view === 'week' ? formatWeekRangeLabel(weekDates) : monthHeadingLabel;

  const weekEventsByDay = useMemo(() => {
    return weekDates.map((d) => {
      const dateKey = toLocalDateKey(d);
      const dayEvents = getEventsForDate(state, dateKey).filter(
        (evt) => activeCategory === 'all' || evt.category === activeCategory
      );
      return {
        date: d,
        dateKey,
        dayShort: WEEKDAY_SHORT[d.getDay()],
        dayNum: d.getDate(),
        isToday: dateKey === todayKey,
        events: dayEvents,
      };
    });
  }, [weekDates, state, activeCategory, todayKey]);

  const monthCells = useMemo(() => {
    return monthDates.map((d) => {
      const dateKey = toLocalDateKey(d);
      const cellEvents = getEventsForDate(state, dateKey).filter(
        (evt) => activeCategory === 'all' || evt.category === activeCategory
      );
      return {
        date: d,
        dateKey,
        dayNum: d.getDate(),
        inCurrentMonth: d.getMonth() === monthCursor.month,
        isToday: dateKey === todayKey,
        events: cellEvents,
      };
    });
  }, [monthDates, monthCursor.month, state, activeCategory, todayKey]);

  const visibleEventCount = useMemo(() => {
    if (view === 'week') {
      return weekEventsByDay.reduce((sum, col) => sum + col.events.length, 0);
    }
    return monthCells.reduce((sum, cell) => sum + cell.events.length, 0);
  }, [view, weekEventsByDay, monthCells]);

  // Clamped current-time position within 07:00..22:00 so the glowing line is always visible on today
  const clampedNowMinutes = Math.min(
    GRID_END_HOUR * 60 + 30,
    Math.max(GRID_START_HOUR * 60, nowMinutes)
  );
  const nowLineTopPx =
    ((clampedNowMinutes - GRID_START_HOUR * 60) / 60) * HOUR_HEIGHT;

  const handlePrev = () => {
    if (view === 'week') {
      const nextAnchor = addDaysKey(anchorDateKey, -7);
      setAnchorDateKey(nextAnchor);
      const parsed = parseLocalDateKey(nextAnchor);
      setMonthCursor({ year: parsed.getFullYear(), month: parsed.getMonth() });
    } else {
      setMonthCursor((prev) => {
        const d = new Date(prev.year, prev.month - 1, 1, 12, 0, 0, 0);
        return { year: d.getFullYear(), month: d.getMonth() };
      });
    }
  };

  const handleNext = () => {
    if (view === 'week') {
      const nextAnchor = addDaysKey(anchorDateKey, 7);
      setAnchorDateKey(nextAnchor);
      const parsed = parseLocalDateKey(nextAnchor);
      setMonthCursor({ year: parsed.getFullYear(), month: parsed.getMonth() });
    } else {
      setMonthCursor((prev) => {
        const d = new Date(prev.year, prev.month + 1, 1, 12, 0, 0, 0);
        return { year: d.getFullYear(), month: d.getMonth() };
      });
    }
  };

  const handleToday = () => {
    setAnchorDateKey(selectedDate);
    const parsed = parseLocalDateKey(selectedDate);
    setMonthCursor({ year: parsed.getFullYear(), month: parsed.getMonth() });
  };

  const submitQuickAdd = (rawInput: string) => {
    const parsed = parseQuickAddEvent(rawInput, anchorDateKey);
    if (!parsed) {
      setStatusMessage('Type an event title, e.g. "dentist Tue 4pm".');
      return;
    }
    actions.addEvent(parsed);
    setQuickText('');
    setStatusMessage(
      parsed.recurrence
        ? `Added recurring event "${parsed.title}" at ${parsed.startTime}.`
        : `Added "${parsed.title}" on ${parsed.date} at ${parsed.startTime}.`
    );
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuickAdd(quickText);
  };

  const openAddModal = (prefillDate?: string) => {
    const targetDate = prefillDate ?? anchorDateKey;
    const dayIndex = parseLocalDateKey(targetDate).getDay();
    setEditingEventId(null);
    setFormError('');
    setFormState({
      title: '',
      date: targetDate,
      startTime: '09:00',
      durationMin: 60,
      category: 'personal',
      location: '',
      isRecurring: false,
      daysOfWeek: [dayIndex],
    });
    setModalOpen(true);
  };

  const openEditModal = (evt: CalendarEvent) => {
    const fallbackDay = parseLocalDateKey(evt.date).getDay();
    setEditingEventId(evt.id);
    setFormError('');
    setFormState({
      title: evt.title,
      date: evt.date,
      startTime: evt.startTime,
      durationMin: evt.durationMin,
      category: evt.category,
      location: evt.location ?? '',
      isRecurring: evt.recurrence?.type === 'weekly',
      daysOfWeek:
        evt.recurrence?.type === 'weekly' && evt.recurrence.daysOfWeek.length > 0
          ? evt.recurrence.daysOfWeek
          : [fallbackDay],
    });
    setModalOpen(true);
  };

  const toggleFormWeekday = (day: number) => {
    setFormState((prev) => {
      const exists = prev.daysOfWeek.includes(day);
      const next = exists
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day];
      return {
        ...prev,
        daysOfWeek: next,
      };
    });
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formState.title.trim();
    if (!cleanTitle) {
      setFormError('Please enter an event title.');
      return;
    }

    const color = EVENT_CATEGORY_META[formState.category].color;
    const effectiveDays =
      formState.daysOfWeek.length > 0
        ? formState.daysOfWeek
        : [parseLocalDateKey(formState.date).getDay()];

    const payload: Omit<CalendarEvent, 'id'> = {
      title: cleanTitle,
      date: formState.date,
      startTime: formState.startTime || '09:00',
      durationMin: Math.max(15, Math.min(480, Number(formState.durationMin) || 60)),
      category: formState.category,
      color,
      location: formState.location.trim() || undefined,
      recurrence: formState.isRecurring
        ? { type: 'weekly', daysOfWeek: effectiveDays }
        : undefined,
    };

    if (editingEventId) {
      actions.updateEvent(editingEventId, payload);
      setStatusMessage(`Updated "${cleanTitle}".`);
    } else {
      actions.addEvent(payload);
      setStatusMessage(`Added "${cleanTitle}".`);
    }
    setModalOpen(false);
  };

  const handleDeleteFromModal = () => {
    if (!editingEventId) return;
    actions.deleteEvent(editingEventId);
    setStatusMessage(`Deleted "${formState.title.trim() || 'event'}".`);
    setModalOpen(false);
  };

  return (
    <div className="space-y-4 sm:space-y-5 overflow-x-hidden">
      {/* Top Header & Quick-Add Controls */}
      <GlassCard variant="elevated" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <WeekIcon size={36} className="shrink-0" />
            <div className="min-w-0">
              <h1
                id={titleId}
                className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
              >
                My Week
              </h1>
              <p className="text-sm font-semibold text-[var(--text-secondary)]">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Week / Month segmented toggle */}
            <div
              role="group"
              aria-label="Calendar view mode"
              className="inline-flex items-center rounded-full bg-white/10 border border-white/20 p-1"
            >
              <button
                type="button"
                aria-pressed={view === 'week'}
                onClick={() => setView('week')}
                className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
                  view === 'week'
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                aria-pressed={view === 'month'}
                onClick={() => setView('month')}
                className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
                  view === 'month'
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                Month
              </button>
            </div>

            {/* Prev / Today / Next */}
            <div className="inline-flex items-center gap-1.5">
              <PillButton
                variant="glass"
                size="sm"
                onClick={handlePrev}
                aria-label={view === 'week' ? 'Previous week' : 'Previous month'}
                icon={<ChevronLeft className="w-4 h-4" aria-hidden="true" />}
              >
                Prev
              </PillButton>
              <PillButton variant="glass" size="sm" onClick={handleToday}>
                Today
              </PillButton>
              <PillButton
                variant="glass"
                size="sm"
                onClick={handleNext}
                aria-label={view === 'week' ? 'Next week' : 'Next month'}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </PillButton>
            </div>

            <PillButton
              variant="solid-white"
              size="sm"
              onClick={() => openAddModal()}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Event
            </PillButton>
          </div>
        </div>

        {/* Quick-Add NLP Form — ONLY input + Add submit button inside <form> */}
        <form
          onSubmit={handleQuickAddSubmit}
          className="flex items-center gap-2 rounded-full bg-white/10 border border-white/25 px-3 sm:px-4 py-1.5 focus-within:border-white/60 focus-within:bg-white/15 transition"
        >
          <label htmlFor={quickInputId} className="sr-only">
            Quick add event
          </label>
          <input
            id={quickInputId}
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            aria-label="Quick add event"
            placeholder="Quick add e.g. dentist Tue 4pm or pilates every Mon Wed 8am"
            className="flex-1 min-w-0 bg-transparent text-sm sm:text-base text-white placeholder:text-white/60 focus:outline-none py-1.5"
          />
          <PillButton type="submit" variant="solid-white" size="sm">
            Add
          </PillButton>
        </form>

        {/* Suggestion chips — strictly outside <form> */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mr-1">
            Try:
          </span>
          {SUGGESTION_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => submitQuickAdd(chip)}
              className="min-h-[34px] rounded-full bg-purple-50/90 border border-purple-200 px-3 py-1 text-xs font-bold text-[var(--text-primary)] hover:bg-purple-100 hover:border-purple-300 transition cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Category Filter Pills — direct sibling <button> elements under one parent */}
        <div
          role="group"
          aria-label="Filter events by category"
          className="flex flex-wrap items-center gap-2 pt-1"
        >
          {CATEGORY_FILTERS.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[36px] inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)]'
                    : 'bg-white/10 text-white border border-white/20 hover:bg-white/18'
                }`}
              >
                {cat.color && (
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                )}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {statusMessage && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs font-semibold text-[#FCE7F3]"
          >
            {statusMessage}
          </p>
        )}
      </GlassCard>

      {/* Calendar Body */}
      <GlassCard variant="default" padding="sm" className="sm:p-5 overflow-hidden">
        {visibleEventCount === 0 && (
          <div className="mb-3 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-sm font-semibold text-white/90 text-center">
            No events match this category.
          </div>
        )}

        {view === 'week' ? (
          <div className="grid grid-cols-1 md:grid-cols-[50px_repeat(7,minmax(0,1fr))] gap-2.5 md:gap-1.5">
            {/* Desktop Left Hour Gutter (labels only, no events or day headers) */}
            {isDesktop && (
              <div
                aria-hidden="true"
                className="flex flex-col pt-[58px] select-none"
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: HOUR_HEIGHT }}
                    className="pr-2 text-right text-[11px] font-bold text-white/60 tabular-nums leading-none"
                  >
                    {String(hour).padStart(2, '0')}:00
                  </div>
                ))}
              </div>
            )}

            {/* 7 Day Columns — EACH column contains both its header AND its event blocks */}
            {weekEventsByDay.map((col) => (
              <div
                key={col.dateKey}
                className={`min-w-0 flex flex-col rounded-2xl border transition ${
                  col.isToday
                    ? 'bg-white/10 border-white/35 shadow-[0_0_24px_rgba(255,179,217,0.18)]'
                    : 'bg-white/[0.04] border-white/15'
                }`}
              >
                {/* Day Header inside column */}
                <div
                  role="columnheader"
                  aria-current={col.isToday ? 'date' : undefined}
                  className={`px-3 py-2.5 border-b border-white/15 flex items-center justify-between md:justify-center gap-1.5 text-center ${
                    col.isToday ? 'bg-white/15 rounded-t-2xl' : ''
                  }`}
                >
                  <span className="text-xs sm:text-sm font-extrabold tracking-wide text-white">
                    {col.dayShort} {col.dayNum}
                  </span>
                  {col.isToday && !isDesktop && (
                    <span className="rounded-full bg-white text-[#5A0E31] px-2 py-0.5 text-[10px] font-extrabold uppercase">
                      Today
                    </span>
                  )}
                </div>

                {/* Desktop Proportional Time Grid vs Mobile Vertical Day Card */}
                {isDesktop ? (
                  <div
                    className="relative flex-1 overflow-hidden"
                    style={{ height: TOTAL_GRID_HEIGHT }}
                  >
                    {/* Subtle hour grid lines */}
                    {HOURS.map((hour, idx) => (
                      <div
                        key={hour}
                        aria-hidden="true"
                        style={{ top: idx * HOUR_HEIGHT }}
                        className="absolute inset-x-0 border-t border-white/10 pointer-events-none"
                      />
                    ))}

                    {/* Glowing current-time horizontal indicator */}
                    {col.isToday && (
                      <div
                        role="separator"
                        aria-label="Current time"
                        style={{ top: nowLineTopPx }}
                        className="absolute inset-x-0 z-20 h-[2px] bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)] pointer-events-none flex items-center"
                      >
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 -ml-1 rounded-full bg-white shadow-[0_0_10px_#FFFFFF]"
                        />
                      </div>
                    )}

                    {/* Event blocks inside this day column */}
                    {col.events.map((evt, idx) => {
                      const startMin = parseMinutesFromTime(evt.startTime);
                      const rawTop =
                        ((startMin - GRID_START_HOUR * 60) / 60) * HOUR_HEIGHT;
                      const topPx = Math.max(
                        2,
                        Math.min(TOTAL_GRID_HEIGHT - 40, rawTop)
                      );
                      const heightPx = Math.max(
                        40,
                        Math.min(
                          TOTAL_GRID_HEIGHT - topPx - 2,
                          (evt.durationMin / 60) * HOUR_HEIGHT
                        )
                      );
                      const hasOverlapSibling = col.events.some(
                        (other, oIdx) =>
                          oIdx !== idx &&
                          Math.abs(
                            parseMinutesFromTime(other.startTime) - startMin
                          ) < 45
                      );
                      const leftPct = hasOverlapSibling && idx % 2 === 1 ? '46%' : '4px';
                      const rightPct = hasOverlapSibling && idx % 2 === 0 ? '46%' : '4px';

                      return (
                        <div
                          key={`${col.dateKey}-${evt.id}`}
                          style={{
                            top: topPx,
                            height: heightPx,
                            left: leftPct,
                            right: rightPct,
                            backgroundColor: hexToRgba(evt.color, 0.3),
                            borderColor: hexToRgba(evt.color, 0.65),
                            borderLeftWidth: '3px',
                            borderLeftColor: evt.color,
                          }}
                          className="group absolute z-10 rounded-xl border px-2 py-1 text-left shadow-[0_6px_16px_rgba(20,2,12,0.28)] backdrop-blur-md overflow-hidden hover:brightness-110 transition"
                        >
                          <button
                            type="button"
                            onClick={() => openEditModal(evt)}
                            className="w-full h-full flex flex-col justify-start text-left cursor-pointer focus:outline-none"
                          >
                            <span className="text-xs font-extrabold text-white leading-tight line-clamp-2 pr-4">
                              {evt.title}
                            </span>
                            <span className="mt-0.5 text-[11px] font-bold text-white/90 tabular-nums inline-flex items-center gap-1">
                              {evt.startTime}
                              {evt.recurrence && (
                                <Repeat
                                  className="w-2.5 h-2.5 opacity-85"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${evt.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              actions.deleteEvent(evt.id);
                              setStatusMessage(`Deleted "${evt.title}".`);
                            }}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/30 text-white/80 hover:bg-black/55 hover:text-white inline-flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-2.5 space-y-2">
                    {col.isToday && (
                      <div
                        role="separator"
                        aria-label="Current time"
                        className="w-full h-[2px] bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)] my-1 rounded-full"
                      />
                    )}
                    {col.events.length === 0 ? (
                      <p className="text-xs text-white/55 px-1 py-1">
                        No events scheduled
                      </p>
                    ) : (
                      col.events.map((evt) => (
                        <div
                          key={`${col.dateKey}-${evt.id}`}
                          style={{
                            backgroundColor: hexToRgba(evt.color, 0.28),
                            borderColor: hexToRgba(evt.color, 0.6),
                            borderLeftWidth: '3px',
                            borderLeftColor: evt.color,
                          }}
                          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => openEditModal(evt)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-extrabold text-white truncate">
                                {evt.title}
                              </span>
                              {evt.recurrence && (
                                <Repeat
                                  className="w-3.5 h-3.5 text-white/85 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold text-white/90 tabular-nums">
                              <span>{evt.startTime}</span>
                              {evt.location && (
                                <span className="inline-flex items-center gap-1 font-semibold text-white/80 truncate">
                                  <MapPin className="w-3 h-3" aria-hidden="true" />
                                  {evt.location}
                                </span>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${evt.title}`}
                            onClick={() => {
                              actions.deleteEvent(evt.id);
                              setStatusMessage(`Deleted "${evt.title}".`);
                            }}
                            className="min-w-[36px] min-h-[36px] rounded-full bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* Month Grid View */
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white">
                {monthHeadingLabel}
              </h2>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
              {WEEKDAY_MONDAY_ORDER.map((wd) => (
                <div
                  key={wd.day}
                  className="py-1 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-white/75"
                >
                  {wd.label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {monthCells.map((cell) => (
                <div
                  key={cell.dateKey}
                  className={`min-w-0 min-h-[76px] sm:min-h-[108px] rounded-xl sm:rounded-2xl border p-1 sm:p-2 flex flex-col gap-1 transition ${
                    cell.isToday
                      ? 'bg-white/15 border-white/45'
                      : cell.inCurrentMonth
                      ? 'bg-white/[0.06] border-white/15'
                      : 'bg-white/[0.02] border-white/10 opacity-55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      aria-current={cell.isToday ? 'date' : undefined}
                      className={`text-xs font-extrabold tabular-nums ${
                        cell.isToday
                          ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-white text-[#5A0E31]'
                          : 'text-white/90 px-1'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    <button
                      type="button"
                      aria-label={`Add event on ${cell.dateKey}`}
                      onClick={() => openAddModal(cell.dateKey)}
                      className="hidden sm:inline-flex w-5 h-5 rounded-full bg-white/10 hover:bg-white/25 text-white items-center justify-center text-xs cursor-pointer"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-1 overflow-hidden">
                    {cell.events.slice(0, 3).map((evt) => (
                      <button
                        key={`${cell.dateKey}-${evt.id}`}
                        type="button"
                        onClick={() => openEditModal(evt)}
                        style={{
                          backgroundColor: hexToRgba(evt.color, 0.3),
                          borderLeft: `2px solid ${evt.color}`,
                        }}
                        className="w-full text-left rounded-md px-1 sm:px-1.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-white truncate hover:brightness-110 cursor-pointer"
                      >
                        <span className="hidden sm:inline tabular-nums mr-1 opacity-85">
                          {evt.startTime}
                        </span>
                        <span>{evt.title}</span>
                      </button>
                    ))}
                    {cell.events.length > 3 && (
                      <span className="block text-[10px] font-bold text-white/75 px-1">
                        +{cell.events.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </GlassCard>

      {/* Add / Edit Event Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEventId ? 'Edit Event' : 'Add Event'}
        subtitle="Schedule single or weekly recurring blocks in your week."
      >
        <form onSubmit={handleSaveModal} className="space-y-4">
          <div>
            <label
              htmlFor="evt-title"
              className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1.5"
            >
              Title
            </label>
            <input
              id="evt-title"
              type="text"
              value={formState.title}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="e.g. Pilates Flow"
              className="w-full rounded-2xl bg-white/10 border border-white/25 px-4 py-2.5 text-sm text-white placeholder:text-white/50 focus:border-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="evt-date"
                className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1.5"
              >
                Date
              </label>
              <input
                id="evt-date"
                type="date"
                value={formState.date}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, date: e.target.value }))
                }
                className="w-full rounded-2xl bg-white/10 border border-white/25 px-3 py-2.5 text-sm text-white focus:border-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="evt-time"
                className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1.5"
              >
                Start time
              </label>
              <input
                id="evt-time"
                type="time"
                value={formState.startTime}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, startTime: e.target.value }))
                }
                className="w-full rounded-2xl bg-white/10 border border-white/25 px-3 py-2.5 text-sm text-white focus:border-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="evt-duration"
                className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1.5"
              >
                Duration (min)
              </label>
              <select
                id="evt-duration"
                value={formState.durationMin}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    durationMin: Number(e.target.value),
                  }))
                }
                className="w-full rounded-2xl bg-[#4A0928] border border-white/25 px-3 py-2.5 text-sm text-white focus:border-white focus:outline-none"
              >
                {[15, 30, 45, 60, 75, 90, 120, 180].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="evt-category"
                className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1.5"
              >
                Category
              </label>
              <select
                id="evt-category"
                value={formState.category}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    category: e.target.value as EventCategory,
                  }))
                }
                className="w-full rounded-2xl bg-[#4A0928] border border-white/25 px-3 py-2.5 text-sm text-white focus:border-white focus:outline-none"
              >
                {(Object.keys(EVENT_CATEGORY_META) as EventCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {EVENT_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="evt-location"
                className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1.5"
              >
                Location (optional)
              </label>
              <input
                id="evt-location"
                type="text"
                value={formState.location}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, location: e.target.value }))
                }
                placeholder="e.g. Home Desk"
                className="w-full rounded-2xl bg-white/10 border border-white/25 px-4 py-2.5 text-sm text-white placeholder:text-white/50 focus:border-white focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-white/8 border border-white/15 p-3.5 space-y-3">
            <label className="inline-flex items-center gap-2.5 text-sm font-bold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={formState.isRecurring}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    isRecurring: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-pink-400 rounded"
              />
              <span>Repeat weekly</span>
            </label>

            {formState.isRecurring && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_MONDAY_ORDER.map((wd) => {
                  const selected = formState.daysOfWeek.includes(wd.day);
                  return (
                    <button
                      key={wd.day}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleFormWeekday(wd.day)}
                      className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition cursor-pointer ${
                        selected
                          ? 'bg-white text-[#5A0E31]'
                          : 'bg-white/10 text-white border border-white/20'
                      }`}
                    >
                      {wd.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {formError && (
            <p role="alert" className="text-xs font-bold text-rose-200">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editingEventId ? (
              <PillButton
                type="button"
                variant="subtle"
                size="sm"
                onClick={handleDeleteFromModal}
                icon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
              >
                Delete
              </PillButton>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <PillButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </PillButton>
              <PillButton type="submit" variant="solid-white" size="sm">
                {editingEventId ? 'Save' : 'Add Event'}
              </PillButton>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
