import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { HabitsIcon, MedalIcon } from '../components/icons/GlossyIcons';
import { Carousel } from '../components/ui/Carousel';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';
import { GlassCard } from '../components/ui/GlassCard';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { ProgressRing } from '../components/ui/ProgressRing';
import { SparklesBurst } from '../components/ui/SparklesBurst';
import { usePlanner } from '../store/PlannerContext';
import { LIFE_AREA_META } from '../store/seed';
import {
  getEarnedMedals,
  getHabitOfTheWeek,
  getHabitStreak,
  getMonthlyHabitHeatmap,
  LIFE_AREA_ORDER,
} from '../store/selectors';
import type { HabitItem, LifeAreaId } from '../types/planner';
import { addDaysKey, toLocalDateKey } from '../utils/date';

const HABIT_ICONS = ['💧', '🩰', '📖', '🍓', '✨', '🌿', '🧘', '🏃'] as const;

const HABIT_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#67E8F9', label: 'Aqua cyan' },
  { hex: '#FF7AB8', label: 'Bloom pink' },
  { hex: '#86EFAC', label: 'Mint green' },
  { hex: '#FB7185', label: 'Coral rose' },
  { hex: '#C4B5FD', label: 'Soft lavender' },
  { hex: '#FDE047', label: 'Sunlit gold' },
  { hex: '#FDBA74', label: 'Warm peach' },
];

const WEEKDAY_HEADERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

function clampTargetDays(raw: string): number {
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) return 1;
  return Math.min(7, Math.max(1, Math.round(parsed)));
}

export const HabitsView: React.FC = () => {
  const { state, setActiveSection, actions } = usePlanner();

  const todayDate = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(todayDate);

  const heroHeadingId = useId();
  const habitsHeadingId = useId();
  const heatmapHeadingId = useId();
  const medalsHeadingId = useId();
  const habitNameInputId = useId();
  const habitTargetInputId = useId();
  const habitAreaSelectId = useId();
  const heatmapSelectId = useId();

  const habitOfWeek = useMemo(
    () => getHabitOfTheWeek(state, todayKey),
    [state, todayKey]
  );
  const medals = useMemo(
    () => getEarnedMedals(state, todayKey),
    [state, todayKey]
  );
  const earnedMedalsCount = medals.filter((m) => m.earned).length;

  // Heatmap selection & month state
  const [selectedHeatmapHabitId, setSelectedHeatmapHabitId] = useState<string>(
    () => state.habits[0]?.id ?? ''
  );
  const [heatmapYear, setHeatmapYear] = useState<number>(() =>
    todayDate.getFullYear()
  );
  const [heatmapMonth0, setHeatmapMonth0] = useState<number>(() =>
    todayDate.getMonth()
  );

  // Sync selected heatmap habit if deleted or added from empty
  useEffect(() => {
    if (state.habits.length === 0) {
      if (selectedHeatmapHabitId !== '') {
        setSelectedHeatmapHabitId('');
      }
      return;
    }
    const stillExists = state.habits.some(
      (h) => h.id === selectedHeatmapHabitId
    );
    if (!stillExists) {
      setSelectedHeatmapHabitId(state.habits[0].id);
    }
  }, [state.habits, selectedHeatmapHabitId]);

  const selectedHeatmapHabit = useMemo(
    () =>
      state.habits.find((h) => h.id === selectedHeatmapHabitId) ??
      state.habits[0] ??
      null,
    [state.habits, selectedHeatmapHabitId]
  );

  const heatmapCells = useMemo(() => {
    if (!selectedHeatmapHabit) return [];
    return getMonthlyHabitHeatmap(
      selectedHeatmapHabit,
      heatmapYear,
      heatmapMonth0
    );
  }, [selectedHeatmapHabit, heatmapYear, heatmapMonth0]);

  const leadingEmptyDays = useMemo(
    () => new Date(heatmapYear, heatmapMonth0, 1, 12, 0, 0, 0).getDay(),
    [heatmapYear, heatmapMonth0]
  );

  const heatmapWeeks = useMemo(() => {
    const items: Array<
      | { kind: 'empty'; key: string }
      | { kind: 'cell'; cell: (typeof heatmapCells)[number] }
    > = [
      ...Array.from({ length: leadingEmptyDays }, (_, idx) => ({
        kind: 'empty' as const,
        key: `empty-${idx}`,
      })),
      ...heatmapCells.map((cell) => ({
        kind: 'cell' as const,
        cell,
      })),
    ];
    const weeks: Array<typeof items> = [];
    for (let i = 0; i < items.length; i += 7) {
      weeks.push(items.slice(i, i + 7));
    }
    return weeks;
  }, [leadingEmptyDays, heatmapCells]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
      }).format(new Date(heatmapYear, heatmapMonth0, 1, 12, 0, 0, 0)),
    [heatmapYear, heatmapMonth0]
  );

  // Sparkle burst per habit toggle
  const [burstKeys, setBurstKeys] = useState<Record<string, number>>({});

  // Add / Edit Habit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitItem | null>(null);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitIcon, setHabitIcon] = useState<string>(HABIT_ICONS[0]);
  const [habitColor, setHabitColor] = useState<string>(HABIT_COLORS[0].hex);
  const [targetDaysDraft, setTargetDaysDraft] = useState<string>('5');
  const [habitLifeArea, setHabitLifeArea] = useState<LifeAreaId | ''>('body');
  const [formError, setFormError] = useState<string | null>(null);

  const completedTodayCount = useMemo(
    () =>
      state.habits.filter((h) => h.completedDates.includes(todayKey)).length,
    [state.habits, todayKey]
  );

  const openAddModal = () => {
    setEditingHabit(null);
    setHabitTitle('');
    setHabitIcon(HABIT_ICONS[0]);
    setHabitColor(HABIT_COLORS[0].hex);
    setTargetDaysDraft('5');
    setHabitLifeArea('body');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (habit: HabitItem) => {
    setEditingHabit(habit);
    setHabitTitle(habit.title);
    setHabitIcon(habit.icon);
    setHabitColor(habit.color);
    setTargetDaysDraft(String(habit.targetDaysPerWeek));
    setHabitLifeArea(habit.lifeArea ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = habitTitle.trim();
    if (!cleanTitle) {
      setFormError('Please enter a habit name.');
      return;
    }

    const clampedTarget = clampTargetDays(targetDaysDraft);
    setTargetDaysDraft(String(clampedTarget));

    if (editingHabit) {
      actions.updateHabit(editingHabit.id, {
        title: cleanTitle,
        icon: habitIcon,
        color: habitColor,
        targetDaysPerWeek: clampedTarget,
        lifeArea: habitLifeArea || undefined,
      });
    } else {
      actions.addHabit({
        title: cleanTitle,
        icon: habitIcon,
        color: habitColor,
        targetDaysPerWeek: clampedTarget,
        lifeArea: habitLifeArea || undefined,
      });
    }

    setFormError(null);
    setModalOpen(false);
  };

  const handleToggleToday = (habit: HabitItem) => {
    const wasDone = habit.completedDates.includes(todayKey);
    actions.toggleHabitDate(habit.id, todayKey);
    if (!wasDone) {
      setBurstKeys((prev) => ({
        ...prev,
        [habit.id]: (prev[habit.id] ?? 0) + 1,
      }));
    }
  };

  const handlePrevMonth = () => {
    if (heatmapMonth0 === 0) {
      setHeatmapYear((y) => y - 1);
      setHeatmapMonth0(11);
    } else {
      setHeatmapMonth0((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (heatmapMonth0 === 11) {
      setHeatmapYear((y) => y + 1);
      setHeatmapMonth0(0);
    } else {
      setHeatmapMonth0((m) => m + 1);
    }
  };

  const spotlightStreak = habitOfWeek
    ? getHabitStreak(habitOfWeek.habit, todayKey)
    : 0;
  const spotlightPercent = habitOfWeek
    ? Math.min(100, Math.round(habitOfWeek.rate * 100))
    : 0;

  const bestOverallStreak = useMemo(() => {
    if (state.habits.length === 0) return 0;
    return state.habits.reduce(
      (max, h) => Math.max(max, getHabitStreak(h, todayKey)),
      0
    );
  }, [state.habits, todayKey]);

  const getHabit30DayStats = (habit: HabitItem) => {
    const doneSet = new Set(habit.completedDates);
    let count30 = 0;
    for (let i = 0; i < 30; i += 1) {
      const key = addDaysKey(todayKey, -i);
      if (doneSet.has(key)) count30 += 1;
    }
    const percent30 = Math.round((count30 / 30) * 100);
    return { count30, percent30 };
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full overflow-x-hidden">
      {/* Airy Centered Hero + 3 Stat Pills + Pastel CTA */}
      <GlassCard
        variant="elevated"
        as="section"
        aria-labelledby={heroHeadingId}
        className="space-y-6 text-center"
      >
        <div className="mx-auto max-w-xl space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-berry)]">
            Build habits. Keep streaks. Feel unstoppable.
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <HabitsIcon size={34} className="shrink-0" />
            <h1
              id={heroHeadingId}
              className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold tracking-tight"
            >
              Habits
            </h1>
          </div>
          <p className="text-sm font-semibold text-[var(--text-secondary)]">
            Track your daily habits and watch your streaks grow 🔥
          </p>
        </div>

        {/* 3 Stat Pills */}
        <div className="mx-auto grid max-w-xl grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white/90 border border-pink-100 px-3 py-3 shadow-sm">
            <div className="text-lg sm:text-xl font-extrabold text-[#DB2777] tabular-nums">
              {completedTodayCount}/{state.habits.length}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">
              Completed Today
            </div>
          </div>
          <div className="rounded-2xl bg-white/90 border border-indigo-100 px-3 py-3 shadow-sm">
            <div className="text-lg sm:text-xl font-extrabold text-[#6366F1] tabular-nums">
              {bestOverallStreak}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">
              Best Streak
            </div>
          </div>
          <div className="rounded-2xl bg-white/90 border border-emerald-100 px-3 py-3 shadow-sm">
            <div className="text-lg sm:text-xl font-extrabold text-[#10B981] tabular-nums">
              {state.habits.length}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">
              Active Habits
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <PillButton
            variant="solid-white"
            size="lg"
            onClick={openAddModal}
            icon={<Plus className="w-4 h-4" aria-hidden="true" />}
          >
            Start a habit
          </PillButton>
          <PillButton
            variant="glass"
            size="md"
            onClick={() => setActiveSection('goals')}
          >
            Link to 2027 Goals
          </PillButton>
        </div>

        {/* Habit of the Week Spotlight */}
        <div className="rounded-2xl bg-white/10 border border-white/20 p-4 sm:p-5 text-left">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                <Sparkles
                  className="w-3.5 h-3.5 text-[#FDE047]"
                  aria-hidden="true"
                />
                <span>Habit of the week</span>
              </div>

              {habitOfWeek ? (
                <>
                  <h2 className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white break-words">
                    <span aria-hidden="true" className="mr-2">
                      {habitOfWeek.habit.icon}
                    </span>
                    {habitOfWeek.habit.title}
                  </h2>
                  <p className="text-sm font-semibold text-white/90">
                    {habitOfWeek.completionsLast7Days} of{' '}
                    {habitOfWeek.habit.targetDaysPerWeek} target days in the
                    last 7 days · {spotlightStreak}d streak
                  </p>
                </>
              ) : (
                <p className="text-sm font-semibold text-white/90 pt-1">
                  No habits tracked yet. Add your first habit to spotlight your
                  weekly champion.
                </p>
              )}
            </div>

            {habitOfWeek && (
              <div className="flex items-center gap-4 shrink-0">
                <ProgressRing
                  value={spotlightPercent}
                  size={84}
                  strokeWidth={8}
                  color={habitOfWeek.habit.color}
                  ariaLabel={`Habit of the week completion ${spotlightPercent}%`}
                  label={
                    <DotMatrixNumber
                      value={spotlightPercent}
                      unit="%"
                      size="sm"
                      ariaLabel={`${spotlightPercent}%`}
                    />
                  }
                />
              </div>
            )}
          </div>
        </div>
      </GlassCard>

      {/* Habits Carousel */}
      <GlassCard
        as="section"
        aria-labelledby={habitsHeadingId}
        delay={0.04}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id={habitsHeadingId}
              className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
            >
              Daily Rhythms
            </h2>
            <p className="text-xs font-semibold text-white/90">
              One-tap check-off updates your streak and monthly heatmap
            </p>
          </div>
          <span className="rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-bold text-white tabular-nums">
            {state.habits.length}{' '}
            {state.habits.length === 1 ? 'habit' : 'habits'}
          </span>
        </div>

        {state.habits.length === 0 ? (
          <div className="rounded-2xl bg-white/8 border border-white/15 p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-white/90">
              Your habit deck is empty. Create a habit to start building daily
              streaks.
            </p>
            <PillButton
              variant="solid-white"
              size="md"
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Habit
            </PillButton>
          </div>
        ) : (
          <Carousel
            ariaLabel="Your habits"
            showDots={true}
            showArrows={true}
            slideClassName="flex-[0_0_auto] w-[224px] sm:w-[272px]"
          >
            {state.habits.map((habit) => {
              const isDoneToday = habit.completedDates.includes(todayKey);
              const streak = getHabitStreak(habit, todayKey);
              const { percent30 } = getHabit30DayStats(habit);
              const areaMeta = habit.lifeArea
                ? LIFE_AREA_META[habit.lifeArea]
                : null;

              return (
                <article
                  key={habit.id}
                  className="relative h-full rounded-2xl bg-white/90 border border-white p-4 pt-5 flex flex-col justify-between gap-3.5 min-w-0 max-w-full shadow-sm overflow-hidden"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-1.5"
                    style={{ backgroundColor: habit.color }}
                    aria-hidden="true"
                  />
                  <SparklesBurst triggerKey={burstKeys[habit.id] ?? 0} />

                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-[var(--font-display)] text-base font-extrabold break-words [overflow-wrap:anywhere]">
                        <span aria-hidden="true" className="mr-1.5">
                          {habit.icon}
                        </span>
                        {habit.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                        <span>Target {habit.targetDaysPerWeek}d/wk</span>
                        {areaMeta && (
                          <span className="rounded-full bg-purple-100/70 px-2 py-0.5 text-[11px] font-bold">
                            {areaMeta.label}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className="inline-flex flex-col items-center justify-center w-11 h-11 rounded-full shrink-0 border font-extrabold tabular-nums text-xs"
                      style={{
                        backgroundColor: `${habit.color}22`,
                        borderColor: `${habit.color}55`,
                      }}
                      aria-label={`${streak}d streak`}
                    >
                      <Flame
                        className="w-3.5 h-3.5"
                        style={{ color: habit.color }}
                        aria-hidden="true"
                      />
                      <span>{streak}</span>
                    </span>
                  </div>

                  {/* 30-day ring + Today Emerald Check */}
                  <div className="flex items-center justify-between gap-3 py-1">
                    <ProgressRing
                      value={percent30}
                      size={64}
                      strokeWidth={6}
                      color={habit.color}
                      ariaLabel={`${habit.title} ${percent30}% in last 30 days`}
                      label={
                        <span className="flex flex-col items-center leading-none">
                          <span className="text-xs font-extrabold tabular-nums">
                            {percent30}%
                          </span>
                          <span className="text-[9px] font-semibold text-[var(--text-muted)]">
                            30 days
                          </span>
                        </span>
                      }
                    />

                    <div className="flex flex-col items-center gap-1">
                      <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                        Today
                      </span>
                      <button
                        type="button"
                        aria-pressed={isDoneToday}
                        aria-label={`Mark ${habit.title} complete`}
                        data-keep-white={isDoneToday ? 'true' : undefined}
                        onClick={() => handleToggleToday(habit)}
                        className={`w-12 h-12 rounded-2xl inline-flex items-center justify-center transition cursor-pointer shadow-sm ${
                          isDoneToday
                            ? 'bg-gradient-to-br from-[#34D399] to-[#10B981] text-white shadow-[0_8px_18px_-4px_rgba(16,185,129,0.45)]'
                            : 'bg-purple-50 border border-purple-200 hover:bg-emerald-50'
                        }`}
                      >
                        <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] border-t border-purple-100 pt-2.5">
                    <span className="inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
                      Streak: <strong className="text-[var(--text-primary)]">{streak}d</strong>
                    </span>
                    <span>
                      Last 30 Days: <strong className="text-[var(--text-primary)]">{percent30}%</strong>
                    </span>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedHeatmapHabitId(habit.id)}
                      className="w-full min-h-[38px] rounded-full bg-purple-50/90 border border-purple-100 px-3 py-1.5 text-xs font-bold hover:bg-purple-100/80 transition cursor-pointer"
                    >
                      View Details
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(habit)}
                        aria-label={`Edit ${habit.title}`}
                        className="flex-1 min-h-[40px] rounded-full bg-white border border-purple-200/80 px-3 py-1.5 text-xs font-bold hover:bg-purple-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.deleteHabit(habit.id)}
                        aria-label={`Delete ${habit.title}`}
                        className="flex-1 min-h-[40px] rounded-full bg-white border border-rose-200/80 px-3 py-1.5 text-xs font-bold hover:bg-rose-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </Carousel>
        )}
      </GlassCard>

      {/* Monthly Habit Heatmap */}
      <GlassCard
        as="section"
        aria-labelledby={heatmapHeadingId}
        delay={0.08}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2
              id={heatmapHeadingId}
              className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
            >
              Monthly Habit Heatmap
            </h2>
            <p className="text-xs font-semibold text-white/90">
              Tap any day to toggle completion for the selected habit
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {state.habits.length > 0 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor={heatmapSelectId}
                  className="text-xs font-bold text-white/90 sr-only"
                >
                  Select habit for heatmap
                </label>
                <select
                  id={heatmapSelectId}
                  aria-label="Heatmap habit"
                  value={selectedHeatmapHabit?.id ?? ''}
                  onChange={(e) => setSelectedHeatmapHabitId(e.target.value)}
                  className="min-h-[44px] rounded-full bg-white/12 border border-white/25 px-3.5 text-xs sm:text-sm font-bold text-white cursor-pointer max-w-[220px]"
                >
                  {state.habits.map((h) => (
                    <option
                      key={h.id}
                      value={h.id}
                      className="bg-[#5A0E31] text-white"
                    >
                      {h.icon} {h.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="text-xs sm:text-sm font-extrabold text-white px-2 min-w-[116px] text-center">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {!selectedHeatmapHabit ? (
          <p className="text-sm font-semibold text-white/90 py-3">
            No habits yet. Add a habit to view its monthly consistency heatmap.
          </p>
        ) : (
          <div className="space-y-2">
            <div
              className="grid grid-cols-7 gap-1 sm:gap-2 text-center"
              aria-hidden="true"
            >
              {WEEKDAY_HEADERS.map((wd, idx) => (
                <span
                  key={idx}
                  className="text-[11px] font-bold text-white/90 uppercase"
                >
                  {wd}
                </span>
              ))}
            </div>

            <div
              role="grid"
              aria-label="Monthly habit heatmap"
              className="space-y-1.5"
            >
              {heatmapWeeks.map((week, weekIdx) => (
                <div
                  key={`week-${weekIdx}`}
                  role="row"
                  className="grid grid-cols-7 gap-1.5"
                >
                  {week.map((item) => {
                    if (item.kind === 'empty') {
                      return <div key={item.key} aria-hidden="true" />;
                    }
                    const { cell } = item;
                    const isToday = cell.dateKey === todayKey;
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        role="gridcell"
                        aria-pressed={cell.completed}
                        data-completed={cell.completed}
                        aria-label={`${cell.dateKey} ${
                          cell.completed ? 'completed' : 'not completed'
                        }`}
                        onClick={() =>
                          actions.toggleHabitDate(
                            selectedHeatmapHabit.id,
                            cell.dateKey
                          )
                        }
                        className={`min-h-[44px] w-full rounded-xl text-xs font-extrabold transition flex items-center justify-center cursor-pointer border ${
                          cell.completed
                            ? 'text-[#3D0724] border-white shadow-sm'
                            : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                        } ${isToday ? 'ring-2 ring-white ring-offset-1 ring-offset-transparent' : ''}`}
                        style={
                          cell.completed
                            ? { backgroundColor: selectedHeatmapHabit.color }
                            : undefined
                        }
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </GlassCard>

      {/* Collectible Medals Carousel */}
      <GlassCard
        as="section"
        aria-labelledby={medalsHeadingId}
        delay={0.12}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <MedalIcon size={28} className="shrink-0" />
            <div>
              <h2
                id={medalsHeadingId}
                className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
              >
                Collectible Medals
              </h2>
              <p className="text-xs font-semibold text-white/90">
                {earnedMedalsCount} of {medals.length} unlocked across your
                2027 rhythms
              </p>
            </div>
          </div>
        </div>

        <Carousel
          ariaLabel="Collectible medals"
          showDots={true}
          showArrows={true}
          slideClassName="flex-[0_0_auto] w-56 sm:w-60"
        >
          {medals.map((medal) => (
            <article
              key={medal.id}
              className={`h-full rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                medal.earned
                  ? 'bg-white/18 border-white/45 shadow-md'
                  : 'bg-white/8 border-white/15'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xl" aria-hidden="true">
                    {medal.icon}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
                      medal.earned
                        ? 'bg-white text-[#5A0E31]'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {medal.earned ? 'Earned' : 'Locked'}
                  </span>
                </div>

                <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white break-words">
                  {medal.title}
                </h3>
                <p className="text-xs font-medium text-white/90 break-words">
                  {medal.description}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="capitalize">{medal.tier}</span>
                  <span className="tabular-nums">{medal.progressPercent}%</span>
                </div>
                <div
                  className="h-2 w-full rounded-full bg-white/15 overflow-hidden"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${medal.progressPercent}%`,
                      backgroundColor: medal.earned ? '#FDE047' : '#FF7AB8',
                    }}
                  />
                </div>
              </div>
            </article>
          ))}
        </Carousel>
      </GlassCard>

      {/* Add / Edit Habit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? 'Edit Habit' : 'Add Habit'}
        subtitle="Build consistent daily rhythms for 2027"
      >
        <form noValidate onSubmit={handleSaveHabit} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="rounded-xl bg-rose-500/30 border border-rose-200/40 px-3.5 py-2 text-xs font-bold text-white"
            >
              {formError}
            </p>
          )}

          <div>
            <label
              htmlFor={habitNameInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Habit name
            </label>
            <input
              id={habitNameInputId}
              type="text"
              value={habitTitle}
              onChange={(e) => {
                setHabitTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. Morning Hydration"
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-semibold text-white placeholder:text-white/75"
            />
          </div>

          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5">
              Icon
            </span>
            <div
              role="radiogroup"
              aria-label="Habit icon"
              className="flex flex-wrap gap-2"
            >
              {HABIT_ICONS.map((icon) => {
                const selected = habitIcon === icon;
                return (
                  <button
                    key={icon}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`Icon ${icon}`}
                    onClick={() => setHabitIcon(icon)}
                    className={`min-w-[44px] min-h-[44px] rounded-xl text-xl flex items-center justify-center transition cursor-pointer border ${
                      selected
                        ? 'bg-white text-[#5A0E31] border-white shadow-md'
                        : 'bg-white/12 text-white border-white/25 hover:bg-white/20'
                    }`}
                  >
                    {icon}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5">
              Color
            </span>
            <div
              role="radiogroup"
              aria-label="Habit color"
              className="flex flex-wrap gap-2"
            >
              {HABIT_COLORS.map((c) => {
                const selected = habitColor === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={c.label}
                    onClick={() => setHabitColor(c.hex)}
                    className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition cursor-pointer border-2 ${
                      selected ? 'border-white scale-105' : 'border-white/30'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {selected && (
                      <Check
                        className="w-4 h-4 text-[#3D0724]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={habitTargetInputId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Target days per week (1–7)
              </label>
              <input
                id={habitTargetInputId}
                type="number"
                min={1}
                max={7}
                value={targetDaysDraft}
                onChange={(e) => setTargetDaysDraft(e.target.value)}
                onBlur={() =>
                  setTargetDaysDraft(String(clampTargetDays(targetDaysDraft)))
                }
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
              />
            </div>

            <div>
              <label
                htmlFor={habitAreaSelectId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Life Area (optional)
              </label>
              <select
                id={habitAreaSelectId}
                value={habitLifeArea}
                onChange={(e) =>
                  setHabitLifeArea(e.target.value as LifeAreaId | '')
                }
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white cursor-pointer"
              >
                <option value="" className="bg-[#5A0E31] text-white">
                  None
                </option>
                {LIFE_AREA_ORDER.map((area) => (
                  <option
                    key={area}
                    value={area}
                    className="bg-[#5A0E31] text-white"
                  >
                    {LIFE_AREA_META[area].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <PillButton
              variant="glass"
              size="md"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </PillButton>
            <PillButton type="submit" variant="solid-white" size="md">
              Save Habit
            </PillButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
