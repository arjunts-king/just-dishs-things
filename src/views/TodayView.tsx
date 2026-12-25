import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Flame,
  GripVertical,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BookIcon,
  CapsuleIcon,
  CoachesIcon,
  GoalsIcon,
  HabitsIcon,
  MedalIcon,
  SleepIcon,
  SparkleIcon,
  StepsIcon,
  StudyIcon,
  WaterDropIcon,
  WeekIcon,
} from '../components/icons/GlossyIcons';
import { Carousel } from '../components/ui/Carousel';
import {
  CoverflowCarousel,
  type CoverflowItem,
} from '../components/ui/CoverflowCarousel';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';
import { ExpandingCard } from '../components/ui/ExpandingCard';
import { GlassCard } from '../components/ui/GlassCard';
import { LiquidWaveGlass } from '../components/ui/LiquidWaveGlass';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { ProgressRing } from '../components/ui/ProgressRing';
import { SparklesBurst } from '../components/ui/SparklesBurst';
import { usePlanner } from '../store/PlannerContext';
import { getDailyCaption, getPastDailyQuotes } from '../data/dailyCaptions';
import {
  get2027GoalsProgress,
  getDailyLog,
  getEarnedMedals,
  getEventsForDate,
  getHydrationPercent,
  getSleepConsistencyScore,
  getSugarFreeStreak,
  getTodayCompletionPercent,
  getTotalStudyHoursThisWeek,
  parseTop3Slot,
  serializeTop3Slot,
  type ParsedTop3Slot,
} from '../store/selectors';
import type { MealCategory, SectionId, SupplementItem, TodoItem } from '../types/planner';
import {
  formatDisplayDate,
  getDateStripKeys,
  getGreeting,
  parseLocalDateKey,
  toLocalDateKey,
} from '../utils/date';

type TimeBlockId = 'morning' | 'afternoon' | 'evening' | 'anytime';

interface TimeBlockMeta {
  id: TimeBlockId;
  label: string;
  rangeLabel: string;
  markers: string[];
  dropHour: number | null;
}

const TIME_BLOCKS: TimeBlockMeta[] = [
  {
    id: 'morning',
    label: 'Morning',
    rangeLabel: '06:00 – 11:59',
    markers: ['08:00', '10:00'],
    dropHour: 9,
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    rangeLabel: '12:00 – 16:59',
    markers: ['13:00', '15:00'],
    dropHour: 14,
  },
  {
    id: 'evening',
    label: 'Evening',
    rangeLabel: '17:00 – 22:59',
    markers: ['18:00', '20:00'],
    dropHour: 19,
  },
  {
    id: 'anytime',
    label: 'Anytime',
    rangeLabel: 'Flexible block',
    markers: [],
    dropHour: null,
  },
];

function getTodoBlockId(scheduledHour: number | null): TimeBlockId {
  if (scheduledHour === null) return 'anytime';
  if (scheduledHour < 12) return 'morning';
  if (scheduledHour < 17) return 'afternoon';
  return 'evening';
}

function formatHourBadge(hour: number | null): string {
  if (hour === null) return 'Anytime';
  return `${String(hour).padStart(2, '0')}:00`;
}

const MEAL_CATEGORY_LABELS: Record<MealCategory, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

const SUPPLEMENT_COLORS = ['#FDE047', '#FF7AB8', '#C4B5FD', '#67E8F9', '#86EFAC'];

export const TodayView: React.FC = () => {
  const { state, setActiveSection, selectedDate, setSelectedDate, actions } =
    usePlanner();

  const todayKey = toLocalDateKey(new Date());
  const log = getDailyLog(state, selectedDate);
  const todayPercent = getTodayCompletionPercent(state, selectedDate);
  const hydrationPercent = getHydrationPercent(state, selectedDate);
  const sugarStreak = getSugarFreeStreak(state, selectedDate);
  const sleepConsistency = getSleepConsistencyScore(state, selectedDate);
  const goalsProgress = get2027GoalsProgress(state);
  const studyHoursThisWeek = getTotalStudyHoursThisWeek(state, selectedDate);
  const medals = getEarnedMedals(state, selectedDate);
  const dateStripKeys = useMemo(() => getDateStripKeys(new Date(), 6, 7), []);
  const todayCaption = useMemo(() => getDailyCaption(new Date()), []);
  const pastQuotes = useMemo(
    () => getPastDailyQuotes(todayCaption.dateKey),
    [todayCaption.dateKey]
  );
  // 0 = today's quote; 1..pastQuotes.length = earlier days (newest-first)
  const [pastQuoteOffset, setPastQuoteOffset] = useState(0);
  const activeQuote =
    pastQuoteOffset > 0 && pastQuotes[pastQuoteOffset - 1]
      ? {
          text: pastQuotes[pastQuoteOffset - 1].quote,
          dateKey: pastQuotes[pastQuoteOffset - 1].dateKey,
          isPast: true,
        }
      : {
          text: todayCaption.quote,
          dateKey: todayCaption.dateKey,
          isPast: false,
        };

  // Top 3 Priorities state
  const top3Slots = useMemo<ParsedTop3Slot[]>(
    () => [0, 1, 2].map((idx) => parseTop3Slot(log.top3[idx])),
    [log.top3]
  );
  const activeTop3 = top3Slots.filter((s) => s.text.trim().length > 0);
  const top3DoneCount = activeTop3.filter((s) => s.done).length;

  // UI state
  const [burstKey, setBurstKey] = useState(0);
  const [quoteStatus, setQuoteStatus] = useState<string | null>(null);
  const [coverflowIndex, setCoverflowIndex] = useState(0);

  // Top 3 editing
  const [editingTop3Idx, setEditingTop3Idx] = useState<number | null>(null);
  const [top3Draft, setTop3Draft] = useState('');

  // Todos state
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoHour, setNewTodoHour] = useState<string>('');
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [todoDraft, setTodoDraft] = useState('');
  const [rescheduleOpenId, setRescheduleOpenId] = useState<string | null>(null);
  const [draggingTodoId, setDraggingTodoId] = useState<string | null>(null);
  const [dragOverBlock, setDragOverBlock] = useState<TimeBlockId | null>(null);

  // Steps draft state so clearing input doesn't snap back to "0" mid-typing
  const [stepsDraft, setStepsDraft] = useState<string>(() => String(log.steps));

  useEffect(() => {
    setStepsDraft(String(log.steps));
  }, [log.steps, selectedDate]);

  useEffect(() => {
    setEditingTop3Idx(null);
    setTop3Draft('');
    setEditingTodoId(null);
    setTodoDraft('');
    setRescheduleOpenId(null);
  }, [selectedDate]);

  // Meals state
  const [newMealName, setNewMealName] = useState('');
  const [newMealCategory, setNewMealCategory] = useState<MealCategory>('snack');

  // Supplement modal state
  const [suppModalOpen, setSuppModalOpen] = useState(false);
  const [editingSupp, setEditingSupp] = useState<SupplementItem | null>(null);
  const [suppName, setSuppName] = useState('');
  const [suppDosage, setSuppDosage] = useState('');
  const [suppReminder, setSuppReminder] = useState('09:00');
  const [suppError, setSuppError] = useState<string | null>(null);

  // Mobile collapsible state for secondary Today cards
  const [mobileExpanded, setMobileExpanded] = useState<
    Record<'food' | 'supp' | 'steps' | 'reading' | 'medals', boolean>
  >({
    food: false,
    supp: false,
    steps: false,
    reading: false,
    medals: false,
  });

  const toggleMobileCard = (
    key: 'food' | 'supp' | 'steps' | 'reading' | 'medals'
  ) => {
    setMobileExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Accessible region heading IDs
  const coverflowHeadingId = useId();
  const top3HeadingId = useId();
  const plannerHeadingId = useId();
  const foodWaterHeadingId = useId();
  const suppHeadingId = useId();
  const stepsHeadingId = useId();
  const readingHeadingId = useId();
  const medalsHeadingId = useId();

  const coverflowItems: CoverflowItem[] = useMemo(
    () => [
      {
        id: 'sleep',
        title: 'Sleep Sanctuary',
        subtitle: `Goal ${state.profile.sleepGoalHours}h · Consistency`,
        metric: log.sleep
          ? `${log.sleep.hours} h (${sleepConsistency}%)`
          : 'No sleep logged',
        badge: 'Sleep',
        icon: <SleepIcon size={24} />,
      },
      {
        id: 'habits',
        title: 'Daily Habits',
        subtitle: 'Streaks & Medals',
        metric: `${state.habits.length} active rhythms`,
        badge: 'Habits',
        icon: <HabitsIcon size={24} />,
      },
      {
        id: 'study',
        title: 'Study Focus',
        subtitle: 'Weekly Deep Work',
        metric: `${studyHoursThisWeek} h logged`,
        badge: 'Study',
        icon: <StudyIcon size={24} />,
      },
      {
        id: 'goals',
        title: '2027 Dream Wheel',
        subtitle: '7 Life Areas & Top 10',
        metric: `${goalsProgress.completed}/${goalsProgress.total} goals`,
        badge: 'Goals',
        icon: <GoalsIcon size={24} />,
      },
      {
        id: 'week',
        title: 'My Week',
        subtitle: 'Schedule & Events',
        metric: `${getEventsForDate(state, selectedDate).length} today`,
        badge: 'My Week',
        icon: <WeekIcon size={24} />,
      },
      {
        id: 'coaches',
        title: 'Coaches',
        subtitle: 'Guided Reset Prompts',
        metric: 'Daily support',
        badge: 'Coaches',
        icon: <CoachesIcon size={24} />,
      },
    ],
    [
      state,
      log.sleep,
      sleepConsistency,
      studyHoursThisWeek,
      goalsProgress.completed,
      goalsProgress.total,
      selectedDate,
    ]
  );

  const activeTracker = coverflowItems[coverflowIndex] ?? coverflowItems[0];

  const handleSaveQuoteToNotes = () => {
    actions.addNote({
      title: `Daily Quote — ${activeQuote.dateKey}`,
      body: `“${activeQuote.text}”`,
      tags: ['quote', '2027'],
      pinned: false,
    });
    setQuoteStatus('Saved quote to Notes');
  };

  const handleToggleTop3 = (idx: number) => {
    if (!top3Slots[idx]?.text.trim()) return;
    const next = top3Slots.map((slot, i) => {
      if (i !== idx) return serializeTop3Slot(slot.text, slot.done);
      const nextDone = !slot.done;
      if (nextDone) setBurstKey((k) => k + 1);
      return serializeTop3Slot(slot.text, nextDone);
    });
    actions.setTop3(selectedDate, next);
  };

  const startEditTop3 = (idx: number) => {
    setEditingTop3Idx(idx);
    setTop3Draft(top3Slots[idx]?.text ?? '');
  };

  const saveEditTop3 = (idx: number) => {
    const trimmed = top3Draft.trim();
    const next = top3Slots.map((slot, i) => {
      if (i !== idx) return serializeTop3Slot(slot.text, slot.done);
      return trimmed ? serializeTop3Slot(trimmed, slot.done) : '';
    });
    actions.setTop3(selectedDate, next);
    setEditingTop3Idx(null);
    setTop3Draft('');
  };

  const handleDeleteTop3 = (idx: number) => {
    const next = top3Slots.map((slot, i) =>
      i === idx ? '' : serializeTop3Slot(slot.text, slot.done)
    );
    actions.setTop3(selectedDate, next);
    if (editingTop3Idx === idx) {
      setEditingTop3Idx(null);
      setTop3Draft('');
    }
  };

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTodoTitle.trim();
    if (!trimmed) return;
    const parsedHour =
      newTodoHour === '' ? null : Number.parseInt(newTodoHour, 10);
    actions.addTodo(selectedDate, {
      title: trimmed,
      scheduledHour: Number.isFinite(parsedHour) ? parsedHour : null,
    });
    setNewTodoTitle('');
  };

  const handleSaveTodoEdit = (todo: TodoItem) => {
    const trimmed = todoDraft.trim();
    if (trimmed) {
      actions.updateTodo(selectedDate, todo.id, { title: trimmed });
    }
    setEditingTodoId(null);
    setTodoDraft('');
  };

  const handleDropOnBlock = (
    e: React.DragEvent<HTMLElement>,
    block: TimeBlockMeta
  ) => {
    e.preventDefault();
    const transferredId = e.dataTransfer?.getData('text/plain');
    const id = transferredId || draggingTodoId;
    if (id) {
      actions.rescheduleTodo(selectedDate, id, block.dropHour);
    }
    setDraggingTodoId(null);
    setDragOverBlock(null);
  };

  const handleAddMeal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMealName.trim();
    if (!trimmed) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    actions.addMeal(selectedDate, {
      name: trimmed,
      category: newMealCategory,
      time: `${hh}:${mm}`,
      sugarFree: log.sugarFreeDay,
    });
    setNewMealName('');
  };

  const handleCloseSuppModal = useCallback(() => {
    setSuppModalOpen(false);
  }, []);

  const openAddSupplementModal = () => {
    setEditingSupp(null);
    setSuppName('');
    setSuppDosage('1 capsule');
    setSuppReminder('09:00');
    setSuppError(null);
    setSuppModalOpen(true);
  };

  const openEditSupplementModal = (supp: SupplementItem) => {
    setEditingSupp(supp);
    setSuppName(supp.name);
    setSuppDosage(supp.dosage);
    setSuppReminder(supp.reminderTime);
    setSuppError(null);
    setSuppModalOpen(true);
  };

  const handleSaveSupplement = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = suppName.trim();
    if (!cleanName) {
      setSuppError('Please enter a supplement name.');
      return;
    }
    const cleanDosage = suppDosage.trim() || '1 serving';
    const cleanReminder = suppReminder.trim() || '09:00';

    if (editingSupp) {
      actions.updateSupplement(editingSupp.id, {
        name: cleanName,
        dosage: cleanDosage,
        reminderTime: cleanReminder,
      });
    } else {
      const color =
        SUPPLEMENT_COLORS[state.supplements.length % SUPPLEMENT_COLORS.length];
      actions.addSupplement({
        name: cleanName,
        dosage: cleanDosage,
        reminderTime: cleanReminder,
        color,
      });
    }
    setSuppModalOpen(false);
  };

  const todosByBlock = useMemo(() => {
    const groups: Record<TimeBlockId, TodoItem[]> = {
      morning: [],
      afternoon: [],
      evening: [],
      anytime: [],
    };
    for (const todo of log.todos) {
      groups[getTodoBlockId(todo.scheduledHour)].push(todo);
    }
    return groups;
  }, [log.todos]);

  const doneTodosCount = log.todos.filter((t) => t.done).length;
  const earnedMedalsCount = medals.filter((m) => m.earned).length;
  const activeSuppIds = useMemo(
    () => new Set(state.supplements.map((s) => s.id)),
    [state.supplements]
  );
  const takenSupplementsCount = log.supplementsTakenIds.filter((id) =>
    activeSuppIds.has(id)
  ).length;
  const activeWindDownIds = useMemo(
    () => new Set(state.windDownChecklist.map((w) => w.id)),
    [state.windDownChecklist]
  );
  const doneWindDownCount = log.windDownDoneIds.filter((id) =>
    activeWindDownIds.has(id)
  ).length;

  return (
    <div className="space-y-5 w-full min-w-0 max-w-full overflow-x-hidden">
      {/* Hero Card + Quote + 14-day Date Strip */}
      <GlassCard variant="elevated" as="section" className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-3 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--accent-pink)]">
                {formatDisplayDate(selectedDate, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/12 border border-white/25 px-2.5 py-0.5 text-[11px] font-bold text-white">
                <SparkleIcon size={13} />
                2027 Dream Planner
              </span>
            </div>

            <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {getGreeting()}, {state.profile.name}
            </h1>

            {/* Daily Quote Card */}
            <figure className="rounded-2xl bg-white/10 border border-white/18 p-3.5 sm:p-4 space-y-2.5">
              <blockquote className="text-sm sm:text-base font-medium text-white leading-relaxed">
                “{activeQuote.text}”
              </blockquote>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <figcaption className="text-xs font-bold text-[var(--text-secondary)]">
                  {activeQuote.isPast
                    ? `Past quote • ${activeQuote.dateKey}`
                    : `Daily sparkle • ${activeQuote.dateKey}`}
                </figcaption>
                <div className="flex flex-wrap items-center gap-2">
                  <PillButton
                    size="sm"
                    variant="glass"
                    disabled={pastQuotes.length === 0}
                    onClick={() => {
                      if (pastQuotes.length === 0) return;
                      setPastQuoteOffset((prev) => (prev + 1) % (pastQuotes.length + 1));
                      setQuoteStatus(null);
                    }}
                  >
                    {activeQuote.isPast && pastQuoteOffset >= pastQuotes.length
                      ? "Today's quote"
                      : 'Past quotes'}
                  </PillButton>
                  {activeQuote.isPast && pastQuoteOffset < pastQuotes.length && (
                    <PillButton
                      size="sm"
                      variant="glass"
                      onClick={() => {
                        setPastQuoteOffset(0);
                        setQuoteStatus(null);
                      }}
                    >
                      Today
                    </PillButton>
                  )}
                  <PillButton
                    size="sm"
                    variant="subtle"
                    onClick={handleSaveQuoteToNotes}
                  >
                    Save to Notes
                  </PillButton>
                </div>
              </div>
              {quoteStatus && (
                <p
                  role="status"
                  className="text-xs font-bold text-[#FCE7F3]"
                >
                  {quoteStatus}
                </p>
              )}
            </figure>
          </div>

          {/* Daily Progress Ring + Back to Today */}
          <div className="flex sm:flex-row lg:flex-col items-center justify-between lg:items-end gap-4 shrink-0">
            <div className="relative flex flex-col items-center gap-1.5">
              <SparklesBurst triggerKey={burstKey} />
              <ProgressRing
                value={todayPercent}
                size={108}
                strokeWidth={10}
                gradient={['#FF7AB8', '#FFFFFF']}
                ariaLabel={`Daily progress ${todayPercent}%`}
                label={
                  <DotMatrixNumber
                    value={todayPercent}
                    unit="%"
                    size="sm"
                    ariaLabel={`${todayPercent}%`}
                  />
                }
              />
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                {todayPercent === 0 &&
                log.todos.length === 0 &&
                log.waterMl === 0 &&
                log.steps === 0 &&
                log.readingPages === 0
                  ? 'Nothing logged yet'
                  : 'Daily Progress'}
              </span>
            </div>

            {selectedDate !== todayKey && (
              <PillButton
                size="sm"
                variant="solid-white"
                onClick={() => setSelectedDate(todayKey)}
              >
                Back to Today
              </PillButton>
            )}
          </div>
        </div>

        {/* 14-day Date Strip */}
        <Carousel ariaLabel="14-day date strip" showDots={false}>
          {dateStripKeys.map((dateKey, idx) => {
            const d = parseLocalDateKey(dateKey);
            const isSelected = dateKey === selectedDate;
            const isRealToday = dateKey === todayKey;
            const dayName = formatDisplayDate(d, { weekday: 'short' });
            const fullLabel = formatDisplayDate(d, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            });

            return (
              <button
                key={dateKey}
                type="button"
                data-date-key={dateKey}
                onClick={() => setSelectedDate(dateKey)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    e.stopPropagation();
                    const nextIdx =
                      e.key === 'ArrowRight'
                        ? Math.min(dateStripKeys.length - 1, idx + 1)
                        : Math.max(0, idx - 1);
                    const nextKey = dateStripKeys[nextIdx];
                    if (nextKey) {
                      setSelectedDate(nextKey);
                      const btn = e.currentTarget
                        .closest('[role="region"]')
                        ?.querySelector<HTMLButtonElement>(
                          `button[data-date-key="${nextKey}"]`
                        );
                      btn?.focus();
                    }
                  }
                }}
                aria-current={isRealToday ? 'date' : undefined}
                aria-pressed={isSelected}
                aria-label={isRealToday ? `${fullLabel} (Today)` : fullLabel}
                className={`min-w-[58px] min-h-[72px] rounded-2xl px-3 py-2 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)] font-extrabold'
                    : 'bg-white/10 text-white border border-white/18 hover:bg-white/18'
                }`}
              >
                <span className="text-[11px] uppercase tracking-wide opacity-85">
                  {dayName}
                </span>
                {' '}
                <span className="text-lg font-extrabold leading-tight">
                  {d.getDate()}
                </span>
                {isRealToday && (
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSelected ? 'bg-[#5A0E31]' : 'bg-[var(--accent-pink)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </Carousel>
      </GlassCard>

      {/* 3D Coverflow Tracker Jumper */}
      <GlassCard
        as="section"
        aria-labelledby={coverflowHeadingId}
        delay={0.04}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id={coverflowHeadingId}
              className="font-[var(--font-display)] text-lg font-bold text-white"
            >
              Jump to Tracker
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Swipe or use arrows, then open the centered tracker
            </p>
          </div>
          <PillButton
            size="sm"
            variant="glass"
            onClick={() => setActiveSection(activeTracker.id as SectionId)}
          >
            Open {activeTracker.badge ?? activeTracker.title}
          </PillButton>
        </div>

        <CoverflowCarousel
          items={coverflowItems}
          activeIndex={coverflowIndex}
          onActiveChange={setCoverflowIndex}
          onItemActivate={(item) => setActiveSection(item.id as SectionId)}
          ariaLabel="Coverflow tracker jumper"
        />
      </GlassCard>

      {/* Bento Row 1: Top 3 Priorities + Daily Planner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Top 3 Priorities */}
        <GlassCard
          as="section"
          aria-labelledby={top3HeadingId}
          delay={0.08}
          className="lg:col-span-5 space-y-4 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[var(--accent-pink)] shrink-0" />
              <h2
                id={top3HeadingId}
                className="font-[var(--font-display)] text-lg font-bold text-white"
              >
                Top 3 Priorities
              </h2>
            </div>
            <span className="rounded-full bg-white/12 border border-white/20 px-2.5 py-0.5 text-xs font-bold text-white">
              {top3DoneCount}/{Math.max(1, activeTop3.length)}
            </span>
          </div>

          <ol className="space-y-2.5">
            {top3Slots.map((slot, idx) => {
              const isEditing = editingTop3Idx === idx;
              return (
                <li
                  key={idx}
                  className="rounded-2xl bg-white/10 border border-white/18 px-3.5 py-2.5 flex items-center gap-2.5 min-h-[52px]"
                >
                  <span className="w-6 h-6 rounded-full bg-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>

                  <input
                    type="checkbox"
                    checked={slot.done}
                    disabled={!slot.text.trim()}
                    onChange={() => handleToggleTop3(idx)}
                    aria-label={slot.text || `Priority ${idx + 1}`}
                    className="w-5 h-5 rounded accent-[#FF7AB8] shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />

                  {isEditing ? (
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <input
                        type="text"
                        value={top3Draft}
                        onChange={(e) => setTop3Draft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveEditTop3(idx);
                          } else if (e.key === 'Escape') {
                            setEditingTop3Idx(null);
                          }
                        }}
                        aria-label={`Priority ${idx + 1}`}
                        placeholder={`Priority ${idx + 1}...`}
                        className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white/15 border border-white/30 px-3 text-sm text-white placeholder:text-white/75"
                      />
                      <PillButton
                        size="sm"
                        variant="solid-white"
                        onClick={() => saveEditTop3(idx)}
                      >
                        Save
                      </PillButton>
                    </div>
                  ) : (
                    <>
                      <span
                        className={`flex-1 min-w-0 text-sm break-words ${
                          slot.done
                            ? 'line-through text-white/85'
                            : 'text-white font-semibold'
                        }`}
                      >
                        {slot.text || `Set priority ${idx + 1}`}
                      </span>
                      <PillButton
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit priority ${idx + 1}`}
                        onClick={() => startEditTop3(idx)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span className="sr-only sm:not-sr-only">Edit</span>
                      </PillButton>
                      {slot.text.trim().length > 0 && (
                        <PillButton
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete priority ${idx + 1}`}
                          onClick={() => handleDeleteTop3(idx)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="sr-only">Delete</span>
                        </PillButton>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        </GlassCard>

        {/* Daily Planner (Time Blocks & Todos) */}
        <GlassCard
          as="section"
          aria-labelledby={plannerHeadingId}
          delay={0.12}
          className="lg:col-span-7 space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id={plannerHeadingId}
                className="font-[var(--font-display)] text-lg font-bold text-white"
              >
                Daily Planner
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {doneTodosCount} of {log.todos.length} tasks completed
              </p>
            </div>
            <PillButton
              size="sm"
              variant="glass"
              onClick={() => setActiveSection('week')}
            >
              Week View
            </PillButton>
          </div>

          <form
            onSubmit={handleAddTodo}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={newTodoTitle}
              onChange={(e) => setNewTodoTitle(e.target.value)}
              placeholder="Add a to-do..."
              aria-label="Add a to-do"
              className="flex-1 min-w-0 min-h-[44px] rounded-full bg-white/12 border border-white/25 px-4 text-sm text-white placeholder:text-white/75"
            />
            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="New to-do time block"
                value={newTodoHour}
                onChange={(e) => setNewTodoHour(e.target.value)}
                className="min-h-[44px] rounded-full bg-white/12 border border-white/25 px-3 text-xs font-semibold text-white cursor-pointer"
              >
                <option value="" className="bg-[#5A0E31] text-white">
                  Anytime
                </option>
                <option value="9" className="bg-[#5A0E31] text-white">
                  AM (09:00)
                </option>
                <option value="14" className="bg-[#5A0E31] text-white">
                  PM (14:00)
                </option>
                <option value="19" className="bg-[#5A0E31] text-white">
                  Eve (19:00)
                </option>
              </select>
              <PillButton
                type="submit"
                size="md"
                variant="solid-white"
                icon={<Plus className="w-4 h-4" />}
              >
                Add
              </PillButton>
            </div>
          </form>

          <div className="space-y-3">
            {TIME_BLOCKS.map((block) => {
              const items = todosByBlock[block.id];
              const isDropTarget = dragOverBlock === block.id;
              return (
                <section
                  key={block.id}
                  aria-label={`${block.label} time block`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverBlock !== block.id) {
                      setDragOverBlock(block.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverBlock === block.id) {
                      setDragOverBlock(null);
                    }
                  }}
                  onDrop={(e) => handleDropOnBlock(e, block)}
                  className={`rounded-2xl border p-3 transition ${
                    isDropTarget
                      ? 'bg-white/18 border-white/60'
                      : 'bg-white/8 border-white/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-[var(--font-display)] text-sm font-bold text-white">
                        {block.label}
                      </h3>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {block.rangeLabel}
                      </span>
                    </div>
                    {block.markers.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        {block.markers.map((marker) => (
                          <span
                            key={marker}
                            className="rounded-full bg-white/10 border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-white/85"
                          >
                            {marker}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-white/80 py-1">
                      Drop or reschedule tasks here
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {items.map((todo) => {
                        const isEditing = editingTodoId === todo.id;
                        const currentBlockId = getTodoBlockId(todo.scheduledHour);
                        return (
                          <li
                            key={todo.id}
                            draggable={!isEditing}
                            onDragStart={(e) => {
                              e.dataTransfer?.setData('text/plain', todo.id);
                              if (e.dataTransfer) {
                                e.dataTransfer.effectAllowed = 'move';
                              }
                              setDraggingTodoId(todo.id);
                            }}
                            onDragEnd={() => {
                              setDraggingTodoId(null);
                              setDragOverBlock(null);
                            }}
                            className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 flex flex-wrap items-center gap-2"
                          >
                            <span
                              aria-hidden="true"
                              className="text-white/60 cursor-grab hidden sm:inline-flex"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>

                            <input
                              type="checkbox"
                              checked={todo.done}
                              onChange={() => {
                                if (!todo.done) setBurstKey((k) => k + 1);
                                actions.toggleTodo(selectedDate, todo.id);
                              }}
                              aria-label={todo.title}
                              className="w-5 h-5 rounded accent-[#FF7AB8] shrink-0 cursor-pointer"
                            />

                            {isEditing ? (
                              <div className="flex-1 min-w-0 flex items-center gap-2">
                                <span className="sr-only">{todo.title}</span>
                                <input
                                  type="text"
                                  value={todoDraft}
                                  onChange={(e) => setTodoDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveTodoEdit(todo);
                                    } else if (e.key === 'Escape') {
                                      setEditingTodoId(null);
                                    }
                                  }}
                                  aria-label={`Edit ${todo.title}`}
                                  className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white/15 border border-white/30 px-3 text-sm text-white placeholder:text-white/75"
                                />
                                <PillButton
                                  size="sm"
                                  variant="solid-white"
                                  onClick={() => handleSaveTodoEdit(todo)}
                                >
                                  Save
                                </PillButton>
                              </div>
                            ) : (
                              <>
                                <span
                                  className={`flex-1 min-w-0 text-sm break-words ${
                                    todo.done
                                      ? 'line-through text-white/85'
                                      : 'text-white font-semibold'
                                  }`}
                                >
                                  {todo.title}
                                </span>

                                <span className="text-[11px] font-bold text-[#FCE7F3] shrink-0">
                                  {formatHourBadge(todo.scheduledHour)}
                                </span>

                                <PillButton
                                  size="sm"
                                  variant="subtle"
                                  aria-label={`Reschedule ${todo.title}`}
                                  aria-expanded={rescheduleOpenId === todo.id}
                                  onClick={() =>
                                    setRescheduleOpenId((prev) =>
                                      prev === todo.id ? null : todo.id
                                    )
                                  }
                                >
                                  Move
                                </PillButton>

                                <PillButton
                                  size="sm"
                                  variant="ghost"
                                  aria-label={`Edit ${todo.title}`}
                                  onClick={() => {
                                    setEditingTodoId(todo.id);
                                    setTodoDraft(todo.title);
                                  }}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span className="sr-only">Edit</span>
                                </PillButton>

                                <PillButton
                                  size="sm"
                                  variant="ghost"
                                  aria-label={`Delete ${todo.title}`}
                                  onClick={() =>
                                    actions.deleteTodo(selectedDate, todo.id)
                                  }
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span className="sr-only">Delete</span>
                                </PillButton>

                                {rescheduleOpenId === todo.id && (
                                  <div
                                    role="group"
                                    aria-label={`Choose time block for ${todo.title}`}
                                    className="w-full pt-2 mt-1 border-t border-white/15 flex flex-wrap items-center gap-1.5"
                                  >
                                    {TIME_BLOCKS.map((targetBlock) => (
                                      <PillButton
                                        key={targetBlock.id}
                                        size="sm"
                                        toggle
                                        active={currentBlockId === targetBlock.id}
                                        variant="glass"
                                        onClick={() => {
                                          actions.rescheduleTodo(
                                            selectedDate,
                                            todo.id,
                                            targetBlock.dropHour
                                          );
                                          setRescheduleOpenId(null);
                                        }}
                                      >
                                        {targetBlock.label}
                                      </PillButton>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {/* Bento Row 2: Food & Water + Supplements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Food & Water Tracking */}
        <GlassCard
          as="section"
          aria-label="Hydration & Nutrition"
          tilt
          delay={0.16}
          className="lg:col-span-6 space-y-4 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <WaterDropIcon size={28} />
              <div className="min-w-0">
                <h2
                  id={foodWaterHeadingId}
                  className="font-[var(--font-display)] text-lg font-bold text-white"
                >
                  Food & Water
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Hydration: {log.waterMl.toLocaleString()} ml / {state.profile.dailyWaterGoalMl.toLocaleString()} ml
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <DotMatrixNumber
                value={hydrationPercent}
                unit="%"
                size="md"
                ariaLabel={`${hydrationPercent}% hydration`}
              />
              <button
                type="button"
                onClick={() => toggleMobileCard('food')}
                aria-expanded={mobileExpanded.food}
                aria-label="Toggle Food and Water details"
                className="md:hidden min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full bg-purple-50 border border-purple-200 cursor-pointer"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileExpanded.food ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div
            className={
              mobileExpanded.food ? 'space-y-4' : 'hidden md:block space-y-4'
            }
          >

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-5">
              <LiquidWaveGlass
                value={hydrationPercent}
                height={120}
                ariaLabel={`Water intake ${hydrationPercent}%`}
                label={
                  <div className="rounded-xl bg-black/45 backdrop-blur-xs px-3 py-1.5">
                    <p className="text-lg font-extrabold text-white leading-tight">
                      {hydrationPercent}%
                    </p>
                    <p className="text-[11px] font-semibold text-white">
                      hydrated
                    </p>
                  </div>
                }
              />
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full flex items-baseline justify-between gap-2 pb-1">
                  <span className="text-xl font-extrabold text-white">
                    {log.waterMl} ml
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Goal: {state.profile.dailyWaterGoalMl.toLocaleString()} ml
                  </span>
                </div>
                <PillButton
                  size="md"
                  variant="accent"
                  onClick={() => {
                    const nextMl = log.waterMl + 250;
                    if (
                      log.waterMl < state.profile.dailyWaterGoalMl &&
                      nextMl >= state.profile.dailyWaterGoalMl
                    ) {
                      setBurstKey((k) => k + 1);
                    }
                    actions.addWater(selectedDate, 250);
                  }}
                >
                  + glass (250ml)
                </PillButton>
                <PillButton
                  size="md"
                  variant="glass"
                  onClick={() => {
                    const nextMl = log.waterMl + 500;
                    if (
                      log.waterMl < state.profile.dailyWaterGoalMl &&
                      nextMl >= state.profile.dailyWaterGoalMl
                    ) {
                      setBurstKey((k) => k + 1);
                    }
                    actions.addWater(selectedDate, 500);
                  }}
                >
                  + bottle (500ml)
                </PillButton>
                <PillButton
                  size="md"
                  variant="subtle"
                  disabled={log.waterUndoStack.length === 0}
                  onClick={() => actions.undoWater(selectedDate)}
                >
                  Undo
                </PillButton>
              </div>

              {/* Sugar-free streak & toggle */}
              <div className="rounded-2xl bg-white/10 border border-white/18 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Flame className="w-4 h-4 text-[#FDE047] shrink-0" />
                  <span>{sugarStreak} day sugar-free streak</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={log.sugarFreeDay}
                  onClick={() => actions.toggleSugarFreeDay(selectedDate)}
                  className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    log.sugarFreeDay
                      ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)]'
                      : 'bg-white/12 text-white border border-white/25 hover:bg-white/20'
                  }`}
                >
                  Sugar-free day
                </button>
              </div>
            </div>
          </div>

          {/* Meals Logging */}
          <div className="pt-2 border-t border-white/15 space-y-2.5">
            <form
              onSubmit={handleAddMeal}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={newMealName}
                onChange={(e) => setNewMealName(e.target.value)}
                placeholder="Add meal or snack..."
                aria-label="Add meal or snack"
                className="flex-1 min-w-0 min-h-[44px] rounded-full bg-white/12 border border-white/25 px-4 text-sm text-white placeholder:text-white/75"
              />
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Meal category"
                  value={newMealCategory}
                  onChange={(e) =>
                    setNewMealCategory(e.target.value as MealCategory)
                  }
                  className="min-h-[44px] rounded-full bg-white/12 border border-white/25 px-3 text-xs font-semibold text-white cursor-pointer"
                >
                  <option value="breakfast" className="bg-[#5A0E31] text-white">
                    Breakfast
                  </option>
                  <option value="lunch" className="bg-[#5A0E31] text-white">
                    Lunch
                  </option>
                  <option value="dinner" className="bg-[#5A0E31] text-white">
                    Dinner
                  </option>
                  <option value="snack" className="bg-[#5A0E31] text-white">
                    Snack
                  </option>
                </select>
                <PillButton type="submit" size="md" variant="solid-white">
                  Add
                </PillButton>
              </div>
            </form>

            {log.meals.length > 0 && (
              <ul className="space-y-1.5">
                {log.meals.map((meal) => (
                  <li
                    key={meal.id}
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white break-words">
                        {meal.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {MEAL_CATEGORY_LABELS[meal.category]} · {meal.time}
                      </p>
                    </div>
                    <PillButton
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete meal ${meal.name}`}
                      onClick={() => actions.deleteMeal(selectedDate, meal.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="sr-only">Delete</span>
                    </PillButton>
                  </li>
                ))}
              </ul>
            )}
          </div>
          </div>
        </GlassCard>

        {/* Supplements Carousel */}
        <GlassCard
          as="section"
          aria-labelledby={suppHeadingId}
          delay={0.2}
          className="lg:col-span-6 space-y-4 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CapsuleIcon size={26} />
              <div>
                <h2
                  id={suppHeadingId}
                  className="font-[var(--font-display)] text-lg font-bold text-white"
                >
                  Supplements
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {takenSupplementsCount} of {state.supplements.length} taken today
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <PillButton
                size="sm"
                variant="solid-white"
                icon={<Plus className="w-4 h-4" />}
                onClick={openAddSupplementModal}
              >
                Add
              </PillButton>
              <button
                type="button"
                onClick={() => toggleMobileCard('supp')}
                aria-expanded={mobileExpanded.supp}
                aria-label="Toggle Supplements details"
                className="md:hidden min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full bg-purple-50 border border-purple-200 cursor-pointer"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileExpanded.supp ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div className={mobileExpanded.supp ? 'block' : 'hidden md:block'}>

          <Carousel ariaLabel="Daily capsule list" showDots={false}>
            {state.supplements.map((supp) => {
              const taken = log.supplementsTakenIds.includes(supp.id);
              return (
                <div
                  key={supp.id}
                  className="w-56 rounded-2xl bg-white/10 border border-white/20 p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white break-words">
                        {supp.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {supp.dosage} · {supp.reminderTime}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full shrink-0 mt-1 border border-white/50"
                      style={{ backgroundColor: supp.color }}
                    />
                  </div>

                  <PillButton
                    size="sm"
                    toggle
                    active={taken}
                    variant="glass"
                    className="w-full"
                    icon={taken ? <Check className="w-3.5 h-3.5" /> : undefined}
                    onClick={() =>
                      actions.toggleSupplementTaken(selectedDate, supp.id)
                    }
                  >
                    {taken ? 'Taken' : 'Mark Taken'}
                  </PillButton>

                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/12">
                    <PillButton
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit ${supp.name}`}
                      onClick={() => openEditSupplementModal(supp)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </PillButton>
                    <PillButton
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${supp.name}`}
                      onClick={() => actions.deleteSupplement(supp.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="sr-only">Delete</span>
                    </PillButton>
                  </div>
                </div>
              );
            })}
          </Carousel>
          </div>
        </GlassCard>
      </div>

      {/* Bento Row 3: Steps, Reading & Weekly Medals */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 min-w-0">
        {/* Steps Card */}
        <GlassCard
          as="section"
          aria-labelledby={stepsHeadingId}
          tilt
          delay={0.24}
          className="lg:col-span-4 space-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StepsIcon size={24} />
              <h2
                id={stepsHeadingId}
                className="font-[var(--font-display)] text-lg font-bold text-white"
              >
                Steps
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <DotMatrixNumber
                value={log.steps}
                size="sm"
                ariaLabel={`${log.steps} steps`}
              />
              <button
                type="button"
                onClick={() => toggleMobileCard('steps')}
                aria-expanded={mobileExpanded.steps}
                aria-label="Toggle Steps details"
                className="md:hidden min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full bg-purple-50 border border-purple-200 cursor-pointer"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileExpanded.steps ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div
            className={
              mobileExpanded.steps ? 'space-y-3' : 'hidden md:block space-y-3'
            }
          >

          <p className="text-sm font-bold text-white">
            {log.steps.toLocaleString()} /{' '}
            {state.profile.dailyStepsGoal.toLocaleString()} steps
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <PillButton
              size="sm"
              variant="accent"
              onClick={() => actions.addSteps(selectedDate, 500)}
            >
              +500
            </PillButton>
            <PillButton
              size="sm"
              variant="glass"
              onClick={() => actions.addSteps(selectedDate, 1000)}
            >
              +1,000
            </PillButton>
            <input
              type="number"
              min={0}
              step={100}
              aria-label="Daily steps count"
              value={stepsDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setStepsDraft(raw);
                if (raw.trim() === '') return;
                const parsed = Number(raw);
                if (Number.isFinite(parsed) && parsed >= 0) {
                  actions.setSteps(selectedDate, Math.round(parsed));
                }
              }}
              onBlur={() => {
                const trimmed = stepsDraft.trim();
                if (trimmed === '') {
                  actions.setSteps(selectedDate, 0);
                  setStepsDraft('0');
                  return;
                }
                const parsed = Number(trimmed);
                if (Number.isFinite(parsed) && parsed >= 0) {
                  const rounded = Math.round(parsed);
                  actions.setSteps(selectedDate, rounded);
                  setStepsDraft(String(rounded));
                } else {
                  setStepsDraft(String(log.steps));
                }
              }}
              className="w-24 min-h-[36px] rounded-full bg-white/12 border border-white/25 px-3 text-sm font-bold text-white"
            />
          </div>
          </div>
        </GlassCard>

        {/* Reading Card */}
        <GlassCard
          as="section"
          aria-labelledby={readingHeadingId}
          tilt
          delay={0.28}
          className="lg:col-span-4 space-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookIcon size={24} />
              <div>
                <h2
                  id={readingHeadingId}
                  className="font-[var(--font-display)] text-lg font-bold text-white"
                >
                  Reading
                </h2>
                <p className="md:hidden text-xs text-[var(--text-secondary)]">
                  {log.readingPages} / {state.profile.dailyReadingGoalPages} pages
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleMobileCard('reading')}
              aria-expanded={mobileExpanded.reading}
              aria-label="Toggle Reading details"
              className="md:hidden min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full bg-purple-50 border border-purple-200 cursor-pointer"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  mobileExpanded.reading ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div
            className={
              mobileExpanded.reading ? 'space-y-3' : 'hidden md:block space-y-3'
            }
          >

          <input
            type="text"
            aria-label="Current book title"
            value={log.readingBook}
            onChange={(e) =>
              actions.setReadingPages(
                selectedDate,
                log.readingPages,
                e.target.value
              )
            }
            placeholder="Book title..."
            className="w-full min-h-[40px] rounded-full bg-white/12 border border-white/25 px-3.5 text-sm font-semibold text-white placeholder:text-white/75"
          />

          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-extrabold text-white">
              {log.readingPages} / {state.profile.dailyReadingGoalPages} pages
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              <PillButton
                size="sm"
                variant="glass"
                aria-label="Remove page"
                disabled={log.readingPages <= 0}
                onClick={() => actions.addReadingPages(selectedDate, -5)}
              >
                −5
              </PillButton>
              <PillButton
                size="sm"
                variant="solid-white"
                aria-label="Add page"
                onClick={() => actions.addReadingPages(selectedDate, 5)}
              >
                +5
              </PillButton>
            </div>
          </div>
          </div>
        </GlassCard>

        {/* Weekly Medals Card */}
        <GlassCard
          as="section"
          aria-labelledby={medalsHeadingId}
          delay={0.32}
          className="md:col-span-2 lg:col-span-4 space-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MedalIcon size={24} />
              <h2
                id={medalsHeadingId}
                className="font-[var(--font-display)] text-lg font-bold text-white"
              >
                Weekly Medals
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-bold text-white">
                {earnedMedalsCount}/{medals.length} earned
              </span>
              <button
                type="button"
                onClick={() => toggleMobileCard('medals')}
                aria-expanded={mobileExpanded.medals}
                aria-label="Toggle Weekly Medals details"
                className="md:hidden min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full bg-purple-50 border border-purple-200 cursor-pointer"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileExpanded.medals ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div className={mobileExpanded.medals ? 'block' : 'hidden md:block'}>

          <Carousel ariaLabel="Weekly medals" showDots={false}>
            {medals.map((medal) => (
              <div
                key={medal.id}
                className={`w-48 rounded-2xl border p-3 space-y-1.5 ${
                  medal.earned
                    ? 'bg-white/16 border-white/35'
                    : 'bg-white/8 border-white/15 opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg" aria-hidden="true">
                    {medal.icon}
                  </span>
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    {medal.tier}
                  </span>
                </div>
                <p className="text-xs font-bold text-white">{medal.title}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {medal.earned ? 'Earned' : `${medal.progressPercent}% progress`}
                </p>
              </div>
            ))}
          </Carousel>
          </div>
        </GlassCard>
      </div>

      {/* Collapsible Evening Wind-Down */}
      <ExpandingCard
        title="Evening Wind-Down"
        subtitle={`${doneWindDownCount} of ${state.windDownChecklist.length} rituals complete`}
        icon={<SleepIcon size={24} />}
        defaultExpanded={false}
        delay={0.36}
      >
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {state.windDownChecklist.map((item) => {
            const checked = log.windDownDoneIds.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() =>
                    actions.toggleWindDownItem(selectedDate, item.id)
                  }
                  aria-pressed={checked}
                  className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-2xl bg-white/10 border border-white/18 px-3.5 py-2 text-left hover:bg-white/15 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-white border-white text-[#5A0E31]'
                          : 'border-white/60'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span
                      className={`text-sm truncate ${
                        checked
                          ? 'line-through text-white/85'
                          : 'text-white font-semibold'
                      }`}
                    >
                      {item.label}
                    </span>
                  </span>
                  {item.defaultTime && (
                    <span className="text-xs font-semibold text-[#FCE7F3] shrink-0">
                      {item.defaultTime}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </ExpandingCard>

      {/* Add / Edit Supplement Modal */}
      <Modal
        open={suppModalOpen}
        onClose={handleCloseSuppModal}
        title={editingSupp ? 'Edit Supplement' : 'Add Supplement'}
        subtitle="Set dosage and daily reminder time."
      >
        <form onSubmit={handleSaveSupplement} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="supp-name-input"
              className="block text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Supplement name
            </label>
            <input
              id="supp-name-input"
              type="text"
              value={suppName}
              onChange={(e) => {
                setSuppName(e.target.value);
                setSuppError(null);
              }}
              placeholder="e.g. Magnesium Glycinate"
              className="w-full min-h-[44px] rounded-2xl bg-white/12 border border-white/25 px-4 text-sm text-white placeholder:text-white/75"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="supp-dosage-input"
                className="block text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Dosage
              </label>
              <input
                id="supp-dosage-input"
                type="text"
                value={suppDosage}
                onChange={(e) => setSuppDosage(e.target.value)}
                placeholder="e.g. 300 mg"
                className="w-full min-h-[44px] rounded-2xl bg-white/12 border border-white/25 px-4 text-sm text-white placeholder:text-white/75"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="supp-time-input"
                className="block text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Reminder time
              </label>
              <input
                id="supp-time-input"
                type="time"
                value={suppReminder}
                onChange={(e) => setSuppReminder(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-white/12 border border-white/25 px-4 text-sm text-white"
              />
            </div>
          </div>

          {suppError && (
            <p role="alert" className="text-xs font-bold text-[#FDE047]">
              {suppError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <PillButton
              variant="ghost"
              onClick={() => setSuppModalOpen(false)}
            >
              Cancel
            </PillButton>
            <PillButton type="submit" variant="solid-white">
              Save
            </PillButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
