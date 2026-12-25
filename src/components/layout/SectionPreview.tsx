import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Flame,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { usePlanner } from '../../store/PlannerContext';
import { getDailyCaption, getPastDailyQuotes } from '../../data/dailyCaptions';
import {
  get2027GoalsProgress,
  getDailyLog,
  getEarnedMedals,
  getEventsForDate,
  getHabitOfTheWeek,
  getHabitStreak,
  getHydrationPercent,
  getLifeWheelSummary,
  getSleepConsistencyScore,
  getStudyWeeklyHoursBySubject,
  getSugarFreeStreak,
  getTodayCompletionPercent,
  getTotalStudyHoursThisWeek,
} from '../../store/selectors';
import type { LifeAreaId, SectionId } from '../../types/planner';
import {
  formatDisplayDate,
  getDateStripKeys,
  getDaysUntil,
  getGreeting,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../utils/date';
import {
  BookIcon,
  CapsuleIcon,
  GoalsIcon,
  HabitsIcon,
  MedalIcon,
  SleepIcon,
  StepsIcon,
  StudyIcon,
  WaterDropIcon,
  WeekIcon,
} from '../icons/GlossyIcons';
import { Carousel } from '../ui/Carousel';
import { CoverflowCarousel, type CoverflowItem } from '../ui/CoverflowCarousel';
import { DotMatrixNumber } from '../ui/DotMatrixNumber';
import { GlassCard } from '../ui/GlassCard';
import { Modal } from '../ui/Modal';
import { PillButton } from '../ui/PillButton';
import { ProgressRing } from '../ui/ProgressRing';
import { SparklesBurst } from '../ui/SparklesBurst';
import { THEME_OPTIONS } from './Sidebar';

export interface SectionPreviewProps {
  section: SectionId;
}

export const SectionPreview: React.FC<SectionPreviewProps> = ({ section }) => {
  const { state, setActiveSection, selectedDate, setSelectedDate, actions } =
    usePlanner();

  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [noteQuery, setNoteQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<LifeAreaId | 'all'>('all');
  const [goalBurstKey, setGoalBurstKey] = useState(0);

  const [exportOpen, setExportOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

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
  const [pastQuoteOffset, setPastQuoteOffset] = useState(0);
  const activeQuoteText =
    pastQuoteOffset > 0 && pastQuotes[pastQuoteOffset - 1]
      ? pastQuotes[pastQuoteOffset - 1].quote
      : todayCaption.quote;

  const coverflowItems: CoverflowItem[] = useMemo(
    () => [
      {
        id: 'sleep',
        title: 'Sleep Sanctuary',
        subtitle: 'Goal 8h · Consistency',
        metric: log.sleep ? `${log.sleep.hours} h (${sleepConsistency}%)` : `${sleepConsistency}% score`,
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
        badge: '2027',
        icon: <GoalsIcon size={24} />,
      },
      {
        id: 'week',
        title: 'My Week',
        subtitle: 'Schedule & Events',
        metric: `${getEventsForDate(state, selectedDate).length} today`,
        badge: 'Week',
        icon: <WeekIcon size={24} />,
      },
    ],
    [
      log.sleep,
      sleepConsistency,
      state,
      selectedDate,
      studyHoursThisWeek,
      goalsProgress.completed,
      goalsProgress.total,
    ]
  );

  const exportPayload = exportOpen ? actions.exportData() : '';

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportPayload);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setCopiedJson(false);
    }
  };

  const handleDownloadExport = () => {
    const blob = new Blob([exportPayload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bloom-planner-2027-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (section === 'today') {
    const doneTodos = log.todos.filter((t) => t.done).length;
    return (
      <div className="space-y-5">
        {/* Hero + Date Strip */}
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--accent-pink)]">
                {formatDisplayDate(selectedDate, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
              <h1 className="mt-1 font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-white">
                {getGreeting()}, {state.profile.name}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                “{activeQuoteText}”
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <ProgressRing
                value={todayPercent}
                size={96}
                strokeWidth={9}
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
              <div className="space-y-2">
                <PillButton
                  size="sm"
                  variant="glass"
                  disabled={pastQuotes.length === 0}
                  onClick={() => {
                    if (pastQuotes.length === 0) return;
                    setPastQuoteOffset((prev) => (prev + 1) % (pastQuotes.length + 1));
                  }}
                >
                  Past quotes
                </PillButton>
                {selectedDate !== todayKey && (
                  <div>
                    <PillButton
                      size="sm"
                      active
                      onClick={() => setSelectedDate(todayKey)}
                    >
                      Back to Today
                    </PillButton>
                  </div>
                )}
              </div>
            </div>
          </div>

          <Carousel ariaLabel="Date strip" showDots={false}>
            {dateStripKeys.map((dateKey) => {
              const d = parseLocalDateKey(dateKey);
              const isSelected = dateKey === selectedDate;
              const isRealToday = dateKey === todayKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  aria-pressed={isSelected}
                  className={`min-w-[60px] min-h-[72px] rounded-2xl px-3 py-2 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)] font-extrabold'
                      : 'bg-white/10 text-white border border-white/15 hover:bg-white/18'
                  }`}
                >
                  <span className="text-[11px] uppercase tracking-wide opacity-80">
                    {formatDisplayDate(d, { weekday: 'short' })}
                  </span>
                  <span className="text-lg font-extrabold leading-tight">
                    {d.getDate()}
                  </span>
                  {isRealToday && (
                    <span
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

        {/* 3D Coverflow Jumper */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-[var(--font-display)] text-lg font-bold">
              Jump to Tracker
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              Click centered card to open
            </span>
          </div>
          <CoverflowCarousel
            items={coverflowItems}
            onItemActivate={(item) => setActiveSection(item.id as SectionId)}
          />
        </GlassCard>

        {/* Bento Row: Hydration + Daily Todos */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <GlassCard tilt className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <WaterDropIcon size={28} />
                <div>
                  <h2 className="font-[var(--font-display)] text-lg font-bold">
                    Hydration & Fuel
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Goal: {state.profile.dailyWaterGoalMl} ml · Sugar-free streak:{' '}
                    {sugarStreak}d
                  </p>
                </div>
              </div>
              <DotMatrixNumber
                value={hydrationPercent}
                unit="%"
                size="md"
                ariaLabel={`${hydrationPercent}% hydration`}
              />
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Logged today</p>
                <p className="text-2xl font-extrabold text-white">
                  {log.waterMl} ml
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--text-muted)]">Steps</p>
                <p className="text-base font-bold text-white inline-flex items-center gap-1">
                  <StepsIcon size={18} />
                  {log.steps.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <PillButton
                size="md"
                variant="accent"
                onClick={() => actions.addWater(selectedDate, 250)}
              >
                + glass (250ml)
              </PillButton>
              <PillButton
                size="md"
                variant="glass"
                onClick={() => actions.addWater(selectedDate, 500)}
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
          </GlassCard>

          <GlassCard className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-[var(--font-display)] text-lg font-bold">
                  Today’s Focus Plan
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {doneTodos} of {log.todos.length} tasks completed
                </p>
              </div>
              <PillButton
                size="sm"
                variant="glass"
                onClick={() => setActiveSection('week')}
              >
                Open Week
              </PillButton>
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTodoTitle.trim()) return;
                actions.addTodo(selectedDate, { title: newTodoTitle });
                setNewTodoTitle('');
              }}
            >
              <input
                type="text"
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                placeholder="Add a focus task for this day..."
                aria-label="New task title"
                className="flex-1 min-h-[44px] rounded-full bg-white/12 border border-white/25 px-4 text-sm text-white placeholder:text-white/60"
              />
              <PillButton type="submit" size="md" active icon={<Plus className="w-4 h-4" />}>
                Add
              </PillButton>
            </form>

            <ul className="space-y-2">
              {log.todos.map((todo) => (
                <li key={todo.id}>
                  <button
                    type="button"
                    onClick={() => actions.toggleTodo(selectedDate, todo.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-left hover:bg-white/15 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          todo.done
                            ? 'bg-white border-white text-[#5A0E31]'
                            : 'border-white/60'
                        }`}
                      >
                        {todo.done && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          todo.done
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-white font-semibold'
                        }`}
                      >
                        {todo.title}
                      </span>
                    </span>
                    {todo.scheduledHour !== null && (
                      <span className="text-xs font-bold text-[#FCE7F3] shrink-0">
                        {String(todo.scheduledHour).padStart(2, '0')}:00
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>

        {/* Supplements + Reading & Medals */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <GlassCard className="lg:col-span-7 space-y-3">
            <div className="flex items-center gap-2">
              <CapsuleIcon size={24} />
              <h2 className="font-[var(--font-display)] text-lg font-bold">
                Supplements
              </h2>
            </div>
            <Carousel ariaLabel="Supplements carousel" showDots={false}>
              {state.supplements.map((supp) => {
                const taken = log.supplementsTakenIds.includes(supp.id);
                return (
                  <div
                    key={supp.id}
                    className="w-52 rounded-2xl bg-white/10 border border-white/20 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white">{supp.name}</p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {supp.dosage} · {supp.reminderTime}
                        </p>
                      </div>
                    </div>
                    <PillButton
                      size="sm"
                      active={taken}
                      variant="glass"
                      className="w-full"
                      onClick={() =>
                        actions.toggleSupplementTaken(selectedDate, supp.id)
                      }
                    >
                      {taken ? 'Taken' : 'Mark Taken'}
                    </PillButton>
                  </div>
                );
              })}
            </Carousel>
          </GlassCard>

          <GlassCard className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookIcon size={24} />
                <h2 className="font-[var(--font-display)] text-lg font-bold">
                  Reading & Medals
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-white">
                <MedalIcon size={18} />
                {medals.filter((m) => m.earned).length}/{medals.length}
              </span>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--text-muted)]">{log.readingBook}</p>
                <p className="text-lg font-extrabold text-white">
                  {log.readingPages} / {state.profile.dailyReadingGoalPages} pages
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <PillButton
                  size="sm"
                  variant="glass"
                  onClick={() => actions.addReadingPages(selectedDate, -5)}
                >
                  -5
                </PillButton>
                <PillButton
                  size="sm"
                  active
                  onClick={() => actions.addReadingPages(selectedDate, 5)}
                >
                  +5
                </PillButton>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>
    );
  }

  if (section === 'week') {
    const eventsToday = getEventsForDate(state, selectedDate);
    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
                My Week
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Schedule for {formatDisplayDate(selectedDate)} · Recurring & single events
              </p>
            </div>
            <PillButton size="sm" variant="glass" onClick={() => setActiveSection('today')}>
              Back to Today
            </PillButton>
          </div>

          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newEventTitle.trim()) return;
              actions.addEvent({
                title: newEventTitle.trim(),
                date: selectedDate,
                startTime: '14:00',
                durationMin: 45,
                category: 'personal',
                color: '#FF7AB8',
              });
              setNewEventTitle('');
            }}
          >
            <input
              type="text"
              value={newEventTitle}
              onChange={(e) => setNewEventTitle(e.target.value)}
              placeholder="Quick add event for selected date..."
              aria-label="New event title"
              className="flex-1 min-w-[200px] min-h-[44px] rounded-full bg-white/12 border border-white/25 px-4 text-sm text-white placeholder:text-white/60"
            />
            <PillButton type="submit" active icon={<Plus className="w-4 h-4" />}>
              Add Event
            </PillButton>
          </form>

          <div className="space-y-2.5">
            {eventsToday.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No events scheduled for {formatDisplayDate(selectedDate)}.
              </p>
            ) : (
              eventsToday.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 border border-white/20 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-bold text-white">{evt.title}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {evt.startTime} · {evt.durationMin}m · {evt.category}
                      {evt.recurrence ? ' · Weekly' : ''}
                    </p>
                  </div>
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: evt.color }}
                  />
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (section === 'sleep') {
    const sleepHours = log.sleep?.hours ?? state.profile.sleepGoalHours;
    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
                Sleep Schedule
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Target {state.profile.targetBedtime} → {state.profile.targetWakeTime} ({state.profile.sleepGoalHours}h goal)
              </p>
            </div>
            <div className="flex items-center gap-4">
              <DotMatrixNumber
                value={sleepHours}
                unit="h"
                size="lg"
                ariaLabel={`${sleepHours} hours`}
              />
              <ProgressRing
                value={sleepConsistency}
                size={84}
                strokeWidth={8}
                ariaLabel={`Sleep consistency ${sleepConsistency}%`}
                label={<span className="text-xs font-extrabold">{sleepConsistency}%</span>}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[6.5, 7.5, 8.0, 8.5].map((hrs) => (
              <PillButton
                key={hrs}
                size="md"
                active={log.sleep?.hours === hrs}
                onClick={() =>
                  actions.upsertSleepLog(selectedDate, {
                    hours: hrs,
                    quality: hrs >= 8 ? 'great' : hrs >= 7 ? 'good' : 'fair',
                    bedtime: state.profile.targetBedtime,
                    wakeTime: state.profile.targetWakeTime,
                  })
                }
              >
                Log {hrs}h
              </PillButton>
            ))}
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Wind-Down Checklist
            </h2>
            {state.windDownChecklist.map((item) => {
              const checked = log.windDownDoneIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => actions.toggleWindDownItem(selectedDate, item.id)}
                  className="w-full min-h-[44px] flex items-center justify-between rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-semibold text-white">
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                        checked ? 'bg-white border-white text-[#5A0E31]' : 'border-white/60'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    {item.label}
                  </span>
                  {item.defaultTime && (
                    <span className="text-xs text-[var(--text-muted)]">
                      {item.defaultTime}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (section === 'habits') {
    const habitOfWeek = getHabitOfTheWeek(state, selectedDate);
    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
                Habits & Streaks
              </h1>
              {habitOfWeek && (
                <p className="text-sm text-[var(--text-secondary)]">
                  Habit of the week: {habitOfWeek.habit.icon} {habitOfWeek.habit.title} (
                  {habitOfWeek.completionsLast7Days}/{habitOfWeek.habit.targetDaysPerWeek})
                </p>
              )}
            </div>
            <PillButton size="sm" variant="glass" onClick={() => setActiveSection('goals')}>
              Link to 2027 Goals
            </PillButton>
          </div>

          <div className="space-y-2.5">
            {state.habits.map((habit) => {
              const checkedToday = habit.completedDates.includes(selectedDate);
              const streak = getHabitStreak(habit, selectedDate);
              return (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => actions.toggleHabitDate(habit.id, selectedDate)}
                  className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-left hover:bg-white/15 transition cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <span className="text-xl">{habit.icon}</span>
                    <span>
                      <span className="block text-sm font-bold text-white">
                        {habit.title}
                      </span>
                      <span className="block text-xs text-[var(--text-secondary)]">
                        Target {habit.targetDaysPerWeek}d/wk · {streak}d streak
                      </span>
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      checkedToday
                        ? 'bg-white text-[#5A0E31]'
                        : 'bg-white/12 text-white border border-white/25'
                    }`}
                  >
                    {checkedToday ? 'Done' : 'Check off'}
                  </span>
                </button>
              );
            })}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (section === 'study') {
    const subjects = getStudyWeeklyHoursBySubject(state, selectedDate);
    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
                Study Tracker
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Total this week: {studyHoursThisWeek} hours
              </p>
            </div>
            <DotMatrixNumber
              value={studyHoursThisWeek}
              unit="h"
              size="md"
              ariaLabel={`${studyHoursThisWeek} hours`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {subjects.map(({ subject, hours, goalProgress }) => {
              const daysLeft = subject.examDate
                ? getDaysUntil(subject.examDate, selectedDate)
                : null;
              return (
                <div
                  key={subject.id}
                  className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white">{subject.name}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {hours}h / {subject.weeklyGoalHours}h weekly goal
                        {daysLeft !== null && ` · Exam in ${daysLeft}d`}
                      </p>
                    </div>
                    <ProgressRing
                      value={goalProgress}
                      size={52}
                      strokeWidth={6}
                      color={subject.color}
                      ariaLabel={`${subject.name} ${goalProgress}%`}
                      label={<span className="text-[11px] font-bold">{goalProgress}%</span>}
                    />
                  </div>
                  <PillButton
                    size="sm"
                    variant="glass"
                    onClick={() =>
                      actions.logStudySession({
                        subjectId: subject.id,
                        date: selectedDate,
                        durationMin: 25,
                        mode: 'pomodoro',
                      })
                    }
                  >
                    Log +25m Pomodoro
                  </PillButton>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (section === 'notes') {
    const q = noteQuery.trim().toLowerCase();
    const filteredNotes = state.notes
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));

    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-4">
          <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
            Notes
          </h1>

          <div className="relative">
            <Search className="w-4 h-4 text-white/70 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={noteQuery}
              onChange={(e) => setNoteQuery(e.target.value)}
              placeholder="Search notes or tags..."
              aria-label="Search notes"
              className="w-full min-h-[44px] rounded-full bg-white/12 border border-white/25 pl-10 pr-4 text-sm text-white placeholder:text-white/60"
            />
          </div>

          <form
            className="space-y-2 rounded-2xl bg-white/8 border border-white/15 p-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newNoteTitle.trim()) return;
              actions.addNote({
                title: newNoteTitle.trim(),
                body: newNoteBody.trim(),
                tags: ['2027'],
                pinned: false,
              });
              setNewNoteTitle('');
              setNewNoteBody('');
            }}
          >
            <input
              type="text"
              value={newNoteTitle}
              onChange={(e) => setNewNoteTitle(e.target.value)}
              placeholder="New note title..."
              aria-label="Note title"
              className="w-full min-h-[40px] rounded-xl bg-white/10 border border-white/20 px-3 text-sm text-white placeholder:text-white/60"
            />
            <textarea
              value={newNoteBody}
              onChange={(e) => setNewNoteBody(e.target.value)}
              placeholder="Capture a reflection or 2027 idea..."
              aria-label="Note body"
              rows={2}
              className="w-full rounded-xl bg-white/10 border border-white/20 p-3 text-sm text-white placeholder:text-white/60"
            />
            <PillButton type="submit" size="sm" active icon={<Plus className="w-4 h-4" />}>
              Save Note
            </PillButton>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-white">{note.title}</p>
                  <PillButton
                    size="sm"
                    active={note.pinned}
                    variant="subtle"
                    onClick={() => actions.togglePinNote(note.id)}
                  >
                    {note.pinned ? 'Pinned' : 'Pin'}
                  </PillButton>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {note.body}
                </p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (section === 'coaches') {
    const waterGap = Math.max(0, state.profile.dailyWaterGoalMl - log.waterMl);
    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
              Sleep & Food Coaches
            </h1>
            <span className="rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-bold text-white">
              Rule-based tips · Not medical advice
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-3">
              <p className="font-bold text-white inline-flex items-center gap-2">
                <SleepIcon size={22} /> Sleep Coach
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                Your 7-day sleep consistency score is{' '}
                <strong className="text-white">{sleepConsistency}%</strong>.{' '}
                {sleepConsistency >= 80
                  ? 'Strong bedtime rhythm! Keep screens off 45m before bed.'
                  : 'Try anchoring your wake time within 20 minutes of your 06:45 target.'}
              </p>
              <PillButton
                size="sm"
                variant="glass"
                onClick={() => setActiveSection('sleep')}
              >
                Review Sleep Schedule
              </PillButton>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-3">
              <p className="font-bold text-white inline-flex items-center gap-2">
                <WaterDropIcon size={22} /> Food & Hydration Coach
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                {waterGap > 0
                  ? `You have ${waterGap} ml remaining to reach today's ${state.profile.dailyWaterGoalMl} ml hydration goal.`
                  : 'Hydration target reached for today!'}
              </p>
              <PillButton
                size="sm"
                active
                onClick={() => actions.addWater(selectedDate, 250)}
              >
                Add +250ml Glass Now
              </PillButton>
            </div>
          </div>
        </GlassCard>
      </div>
    );
  }

  if (section === 'goals') {
    const wheelSummary = getLifeWheelSummary(state);
    const filteredGoals = state.goals2027.filter(
      (g) => selectedArea === 'all' || g.lifeArea === selectedArea
    );
    return (
      <div className="space-y-5">
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
                2027 Dream Goals & Life Wheel
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {state.profile.visionStatement}
              </p>
            </div>
            <div className="relative">
              <SparklesBurst triggerKey={goalBurstKey} />
              <ProgressRing
                value={goalsProgress.percent}
                size={84}
                strokeWidth={8}
                ariaLabel={`2027 goals ${goalsProgress.percent}%`}
                label={<span className="text-xs font-extrabold">{goalsProgress.percent}%</span>}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <PillButton
              size="sm"
              active={selectedArea === 'all'}
              onClick={() => setSelectedArea('all')}
            >
              All 7 Areas
            </PillButton>
            {wheelSummary.map((slice) => (
              <PillButton
                key={slice.area}
                size="sm"
                active={selectedArea === slice.area}
                onClick={() => setSelectedArea(slice.area)}
                badge={`${slice.completedCount}/${slice.goals.length}`}
              >
                {slice.label}
              </PillButton>
            ))}
          </div>

          <div className="space-y-2">
            {filteredGoals.map((goal) => (
              <button
                key={goal.id}
                type="button"
                onClick={() => {
                  if (!goal.done) {
                    setGoalBurstKey((k) => k + 1);
                  }
                  actions.toggleGoal(goal.id);
                }}
                className="w-full min-h-[48px] flex items-center justify-between gap-3 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-left hover:bg-white/15 transition cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      goal.done
                        ? 'bg-white border-white text-[#5A0E31]'
                        : 'border-white/60'
                    }`}
                  >
                    {goal.done && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block text-sm font-bold truncate ${
                        goal.done
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-white'
                      }`}
                    >
                      {goal.isTop10 && goal.top10Rank ? `#${goal.top10Rank} ` : ''}
                      {goal.title}
                    </span>
                    <span className="block text-xs text-[var(--text-secondary)] uppercase">
                      {goal.lifeArea} · {goal.targetQuarter ?? '2027'}
                    </span>
                  </span>
                </span>
                <span className="text-xs font-extrabold text-[#FCE7F3] shrink-0">
                  {goal.done ? '100%' : `${goal.progress}%`}
                </span>
              </button>
            ))}
          </div>
        </GlassCard>
      </div>
    );
  }

  // section === 'me'
  return (
    <div className="space-y-5">
      <GlassCard variant="elevated" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-extrabold">
              {state.profile.name}’s 2027 Profile
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {state.profile.visionStatement}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" /> Local-first · No login
          </span>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Theme Preset
          </h2>
          <div className="flex flex-wrap gap-2">
            {THEME_OPTIONS.map((t) => (
              <PillButton
                key={t.id}
                size="md"
                active={state.profile.theme === t.id}
                onClick={() => actions.setTheme(t.id)}
              >
                {t.label}
              </PillButton>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-white/15">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Backup & Data Portability
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <PillButton
              size="md"
              active
              icon={<Download className="w-4 h-4" />}
              onClick={() => setExportOpen(true)}
            >
              Export JSON
            </PillButton>
            <PillButton
              size="md"
              variant="glass"
              icon={<Upload className="w-4 h-4" />}
              onClick={() => {
                setImportStatus(null);
                setImportOpen(true);
              }}
            >
              Import JSON
            </PillButton>
            <PillButton
              size="md"
              variant="subtle"
              icon={<RotateCcw className="w-4 h-4" />}
              onClick={() => setConfirmResetOpen(true)}
            >
              Reset Defaults
            </PillButton>
          </div>
        </div>
      </GlassCard>

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Bloom Planner JSON"
        subtitle="Schema version 1 backup — stored only on your device."
      >
        <div className="space-y-4">
          <pre className="max-h-64 overflow-auto rounded-2xl bg-black/35 border border-white/15 p-3 text-xs text-white/90">
            {exportPayload}
          </pre>
          <div className="flex flex-wrap gap-2">
            <PillButton
              size="md"
              active
              icon={<Copy className="w-4 h-4" />}
              onClick={handleCopyExport}
            >
              {copiedJson ? 'Copied!' : 'Copy JSON'}
            </PillButton>
            <PillButton
              size="md"
              variant="glass"
              icon={<Download className="w-4 h-4" />}
              onClick={handleDownloadExport}
            >
              Download .json
            </PillButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Bloom Planner JSON"
        subtitle="Paste exported schemaVersion 1 JSON to restore your data."
      >
        <div className="space-y-4">
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={7}
            placeholder='{"schemaVersion": 1, "exportedAt": "...", "state": {...}}'
            aria-label="Paste JSON backup"
            className="w-full rounded-2xl bg-black/30 border border-white/20 p-3 text-xs text-white placeholder:text-white/50"
          />
          {importStatus && (
            <p className="text-sm font-semibold text-[var(--accent-pink)]">
              {importStatus}
            </p>
          )}
          <div className="flex gap-2">
            <PillButton
              size="md"
              active
              onClick={() => {
                const res = actions.importState(importText);
                if (res.ok) {
                  setImportOpen(false);
                  setImportText('');
                } else {
                  setImportStatus(res.error);
                }
              }}
            >
              Apply Import
            </PillButton>
            <PillButton
              size="md"
              variant="glass"
              onClick={() => setImportOpen(false)}
            >
              Cancel
            </PillButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset to 2027 Sample Data?"
        subtitle="This replaces local changes with fresh date-anchored sample data."
      >
        <div className="flex flex-wrap gap-2">
          <PillButton
            size="md"
            variant="accent"
            icon={<Flame className="w-4 h-4" />}
            onClick={() => {
              actions.resetData();
              setConfirmResetOpen(false);
            }}
          >
            Confirm Reset
          </PillButton>
          <PillButton
            size="md"
            variant="glass"
            onClick={() => setConfirmResetOpen(false)}
          >
            Cancel
          </PillButton>
        </div>
      </Modal>
    </div>
  );
};
