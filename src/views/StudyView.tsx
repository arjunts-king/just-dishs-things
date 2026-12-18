import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StudyIcon } from '../components/icons/GlossyIcons';
import { Carousel } from '../components/ui/Carousel';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';
import { GlassCard } from '../components/ui/GlassCard';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { ProgressRing } from '../components/ui/ProgressRing';
import { usePrefersReducedMotion } from '../components/ui/usePrefersReducedMotion';
import { usePlanner } from '../store/PlannerContext';
import {
  getStudyWeeklyHoursBySubject,
  getTotalStudyHoursThisWeek,
} from '../store/selectors';
import type { StudySubject } from '../types/planner';
import { formatDisplayDate, getDaysUntil, toLocalDateKey } from '../utils/date';

const SUBJECT_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#FF7AB8', label: 'Bloom pink' },
  { hex: '#C4B5FD', label: 'Soft lavender' },
  { hex: '#FDBA74', label: 'Warm peach' },
  { hex: '#86EFAC', label: 'Mint green' },
  { hex: '#67E8F9', label: 'Aqua cyan' },
  { hex: '#FDE047', label: 'Sunlit gold' },
];

const POMODORO_SECONDS = 25 * 60;

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getExamCountdownLabel(
  examDate: string | null,
  todayKey: string
): { label: string; isUrgent: boolean } | null {
  if (!examDate) return null;
  try {
    const days = getDaysUntil(examDate, todayKey);
    if (Number.isNaN(days)) return null;
    if (days < 0) return { label: 'Passed', isUrgent: false };
    if (days === 0) return { label: 'Today', isUrgent: true };
    return { label: `${days}d`, isUrgent: days <= 7 };
  } catch {
    return null;
  }
}

export const StudyView: React.FC = () => {
  const { state, actions } = usePlanner();
  const reducedMotion = usePrefersReducedMotion();

  const todayKey = toLocalDateKey(new Date());

  const heroHeadingId = useId();
  const subjectsHeadingId = useId();
  const timerHeadingId = useId();
  const chartHeadingId = useId();
  const sessionsHeadingId = useId();
  const timerSubjectSelectId = useId();
  const subjNameInputId = useId();
  const subjGoalInputId = useId();
  const subjExamTitleInputId = useId();
  const subjExamDateInputId = useId();
  const manualSubjSelectId = useId();
  const manualDurationInputId = useId();
  const manualDateInputId = useId();

  const subjectSummaries = useMemo(
    () => getStudyWeeklyHoursBySubject(state, todayKey),
    [state, todayKey]
  );
  const totalWeeklyHours = useMemo(
    () => getTotalStudyHoursThisWeek(state, todayKey),
    [state, todayKey]
  );

  const subjectMap = useMemo(() => {
    const map = new Map<string, StudySubject>();
    for (const s of state.studySubjects) {
      map.set(s.id, s);
    }
    return map;
  }, [state.studySubjects]);

  // Flip cards state & per-card flashcard drafts
  const [flippedMap, setFlippedMap] = useState<Record<string, boolean>>({});
  const [cardFrontDraft, setCardFrontDraft] = useState<Record<string, string>>(
    {}
  );
  const [cardBackDraft, setCardBackDraft] = useState<Record<string, string>>(
    {}
  );
  const [cardError, setCardError] = useState<Record<string, string | null>>({});

  // Timer state
  const [timerMode, setTimerMode] = useState<'pomodoro' | 'stopwatch'>(
    'pomodoro'
  );
  const [timerSubjectId, setTimerSubjectId] = useState<string>(
    () => state.studySubjects[0]?.id ?? ''
  );
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerStatus, setTimerStatus] = useState<string | null>(null);
  const autoLoggedRef = useRef(false);

  // Sync timer subject if deleted or added
  useEffect(() => {
    if (state.studySubjects.length === 0) {
      if (timerSubjectId !== '') {
        setTimerSubjectId('');
        setIsRunning(false);
        setElapsedSeconds(0);
        autoLoggedRef.current = false;
      }
      return;
    }
    if (!state.studySubjects.some((s) => s.id === timerSubjectId)) {
      setTimerSubjectId(state.studySubjects[0].id);
      setIsRunning(false);
      setElapsedSeconds(0);
      autoLoggedRef.current = false;
    }
  }, [state.studySubjects, timerSubjectId]);

  // Timer tick interval
  useEffect(() => {
    if (!isRunning) return;
    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isRunning]);

  // Auto-log when Pomodoro completes 25:00
  useEffect(() => {
    if (
      timerMode === 'pomodoro' &&
      isRunning &&
      elapsedSeconds >= POMODORO_SECONDS &&
      !autoLoggedRef.current
    ) {
      autoLoggedRef.current = true;
      setIsRunning(false);
      setElapsedSeconds(0);
      if (timerSubjectId) {
        actions.logStudySession({
          subjectId: timerSubjectId,
          date: todayKey,
          durationMin: 25,
          mode: 'pomodoro',
        });
        const subjName = subjectMap.get(timerSubjectId)?.name ?? 'Subject';
        setTimerStatus(`Completed 25m Pomodoro for ${subjName}.`);
      }
    } else if (elapsedSeconds < POMODORO_SECONDS) {
      autoLoggedRef.current = false;
    }
  }, [
    timerMode,
    isRunning,
    elapsedSeconds,
    timerSubjectId,
    actions,
    todayKey,
    subjectMap,
  ]);

  const handleSwitchMode = (nextMode: 'pomodoro' | 'stopwatch') => {
    if (nextMode === timerMode) return;
    setIsRunning(false);
    setElapsedSeconds(0);
    autoLoggedRef.current = false;
    setTimerMode(nextMode);
    setTimerStatus(null);
  };

  const handleStartOrResume = () => {
    if (!timerSubjectId) return;
    setTimerStatus(null);
    setIsRunning(true);
  };

  const handlePause = () => {
    setIsRunning(false);
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    setElapsedSeconds(0);
    autoLoggedRef.current = false;
    setTimerStatus(null);
  };

  const handleLogTimerSession = () => {
    if (!timerSubjectId || elapsedSeconds <= 0) return;
    const durationMin = Math.max(1, Math.round(elapsedSeconds / 60));
    actions.logStudySession({
      subjectId: timerSubjectId,
      date: todayKey,
      durationMin,
      mode: timerMode,
    });
    const subjName = subjectMap.get(timerSubjectId)?.name ?? 'Subject';
    setIsRunning(false);
    setElapsedSeconds(0);
    autoLoggedRef.current = false;
    setTimerStatus(`Logged ${durationMin}m ${timerMode} session for ${subjName}.`);
  };

  const displayedTimerSeconds =
    timerMode === 'pomodoro'
      ? Math.max(0, POMODORO_SECONDS - elapsedSeconds)
      : elapsedSeconds;

  // Subject CRUD Modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<StudySubject | null>(
    null
  );
  const [subjName, setSubjName] = useState('');
  const [subjGoalDraft, setSubjGoalDraft] = useState('5');
  const [subjColor, setSubjColor] = useState<string>(SUBJECT_COLORS[0].hex);
  const [subjExamTitle, setSubjExamTitle] = useState('');
  const [subjExamDate, setSubjExamDate] = useState('');
  const [subjFormError, setSubjFormError] = useState<string | null>(null);

  const openAddSubjectModal = () => {
    setEditingSubject(null);
    setSubjName('');
    setSubjGoalDraft('5');
    setSubjColor(SUBJECT_COLORS[0].hex);
    setSubjExamTitle('');
    setSubjExamDate('');
    setSubjFormError(null);
    setSubjectModalOpen(true);
  };

  const openEditSubjectModal = (subj: StudySubject) => {
    setEditingSubject(subj);
    setSubjName(subj.name);
    setSubjGoalDraft(String(subj.weeklyGoalHours));
    setSubjColor(subj.color);
    setSubjExamTitle(subj.examTitle ?? '');
    setSubjExamDate(subj.examDate ?? '');
    setSubjFormError(null);
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = subjName.trim();
    if (!cleanName) {
      setSubjFormError('Please enter a subject name.');
      return;
    }

    const parsedGoal = Number.parseFloat(subjGoalDraft);
    const cleanGoal = Number.isFinite(parsedGoal)
      ? Math.round(parsedGoal * 10) / 10
      : Number.NaN;
    if (!Number.isFinite(cleanGoal) || cleanGoal <= 0) {
      setSubjFormError('Weekly hour goal must be greater than 0 (minimum 0.1h).');
      return;
    }
    const cleanExamTitle = subjExamTitle.trim() || undefined;
    const cleanExamDate = subjExamDate.trim() || null;

    if (editingSubject) {
      actions.updateStudySubject(editingSubject.id, {
        name: cleanName,
        weeklyGoalHours: cleanGoal,
        color: subjColor,
        examTitle: cleanExamTitle,
        examDate: cleanExamDate,
      });
    } else {
      actions.addStudySubject({
        name: cleanName,
        weeklyGoalHours: cleanGoal,
        color: subjColor,
        examTitle: cleanExamTitle,
        examDate: cleanExamDate,
        notes: '',
        flashcards: [],
      });
    }

    setSubjFormError(null);
    setSubjectModalOpen(false);
  };

  // Manual Session Modal state
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSubjectId, setManualSubjectId] = useState<string>(
    () => state.studySubjects[0]?.id ?? ''
  );
  const [manualDurationDraft, setManualDurationDraft] = useState('30');
  const [manualDate, setManualDate] = useState(todayKey);

  const openManualSessionModal = () => {
    setManualSubjectId(state.studySubjects[0]?.id ?? '');
    setManualDurationDraft('30');
    setManualDate(todayKey);
    setManualModalOpen(true);
  };

  const handleSaveManualSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSubjectId) return;
    const parsed = Number.parseInt(manualDurationDraft, 10);
    const clampedMin = Math.max(1, Number.isNaN(parsed) ? 1 : Math.round(parsed));
    actions.logStudySession({
      subjectId: manualSubjectId,
      date: manualDate || todayKey,
      durationMin: clampedMin,
      mode: 'manual',
    });
    setManualModalOpen(false);
  };

  const handleAddFlashcard = (subject: StudySubject, e: React.FormEvent) => {
    e.preventDefault();
    const front = (cardFrontDraft[subject.id] ?? '').trim();
    const back = (cardBackDraft[subject.id] ?? '').trim();
    if (!front || !back) {
      setCardError((prev) => ({
        ...prev,
        [subject.id]: 'Both front and back are required.',
      }));
      return;
    }
    const nextCards = [
      ...(subject.flashcards ?? []),
      {
        id: `fc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        front,
        back,
      },
    ];
    actions.updateStudySubject(subject.id, { flashcards: nextCards });
    setCardFrontDraft((prev) => ({ ...prev, [subject.id]: '' }));
    setCardBackDraft((prev) => ({ ...prev, [subject.id]: '' }));
    setCardError((prev) => ({ ...prev, [subject.id]: null }));
  };

  const handleDeleteFlashcard = (subject: StudySubject, cardId: string) => {
    const nextCards = (subject.flashcards ?? []).filter((c) => c.id !== cardId);
    actions.updateStudySubject(subject.id, { flashcards: nextCards });
  };

  const chartData = useMemo(
    () =>
      subjectSummaries.map((item) => ({
        id: item.subject.id,
        name:
          item.subject.name.length > 14
            ? `${item.subject.name.slice(0, 13)}…`
            : item.subject.name,
        fullName: item.subject.name,
        hours: item.hours,
        goal: item.subject.weeklyGoalHours,
        color: item.subject.color,
      })),
    [subjectSummaries]
  );

  const sortedSessions = useMemo(
    () =>
      [...state.studySessions].sort((a, b) =>
        b.completedAt.localeCompare(a.completedAt)
      ),
    [state.studySessions]
  );

  return (
    <div className="space-y-5 min-w-0 max-w-full overflow-x-hidden">
      {/* Header */}
      <GlassCard
        variant="elevated"
        as="section"
        aria-labelledby={heroHeadingId}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <StudyIcon size={36} className="shrink-0" />
            <div className="min-w-0">
              <h1
                id={heroHeadingId}
                className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
              >
                Study Tracker
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-white/90">
                Deep focus sprints, flashcards &amp; weekly mastery · Just
                Dish&apos;s Things
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-2 flex items-center gap-3">
              <DotMatrixNumber
                value={totalWeeklyHours}
                unit="h"
                size="sm"
                ariaLabel={`${totalWeeklyHours} hours this week`}
              />
              <span className="text-xs font-bold text-white/90">
                this week
              </span>
            </div>

            <PillButton
              variant="solid-white"
              size="md"
              onClick={openAddSubjectModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Subject
            </PillButton>
          </div>
        </div>
      </GlassCard>

      {/* Subjects Carousel with 3D Flip Cards */}
      <GlassCard
        as="section"
        aria-labelledby={subjectsHeadingId}
        delay={0.04}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id={subjectsHeadingId}
              className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
            >
              Study Subjects
            </h2>
            <p className="text-xs font-semibold text-white/90">
              Flip any card for study notes and flashcards
            </p>
          </div>
          <span className="rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-bold text-white tabular-nums">
            {state.studySubjects.length}{' '}
            {state.studySubjects.length === 1 ? 'subject' : 'subjects'}
          </span>
        </div>

        {subjectSummaries.length === 0 ? (
          <div className="rounded-2xl bg-white/8 border border-white/15 p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-white/90">
              No study subjects yet. Add a subject to track weekly study hours
              and flashcards.
            </p>
            <PillButton
              variant="solid-white"
              size="md"
              onClick={openAddSubjectModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Subject
            </PillButton>
          </div>
        ) : (
          <Carousel
            ariaLabel="Study subjects"
            showDots={true}
            showArrows={true}
            slideClassName="flex-[0_0_auto] w-[224px] sm:w-[300px]"
          >
            {subjectSummaries.map(({ subject, hours, goalProgress }) => {
              const isFlipped = Boolean(flippedMap[subject.id]);
              const countdown = getExamCountdownLabel(
                subject.examDate,
                todayKey
              );
              const flashcards = subject.flashcards ?? [];

              return (
                <article
                  key={subject.id}
                  className="h-full min-w-0 max-w-full"
                  style={{
                    perspective: reducedMotion ? undefined : '1000px',
                  }}
                >
                  <div
                    className="h-full rounded-2xl bg-white/10 border border-white/20 p-4 flex flex-col justify-between gap-3 min-w-0"
                    style={{
                      transformStyle: reducedMotion
                        ? undefined
                        : 'preserve-3d',
                      transform: reducedMotion
                        ? 'none'
                        : isFlipped
                        ? 'rotateY(180deg)'
                        : 'rotateY(0deg)',
                      transition: reducedMotion
                        ? 'none'
                        : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* Front Face */}
                    <div
                      hidden={isFlipped}
                      className={isFlipped ? 'hidden' : 'space-y-3 min-w-0'}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: subject.color }}
                            aria-hidden="true"
                          />
                          <h3 className="font-[var(--font-display)] text-base font-extrabold text-white break-words min-w-0">
                            {subject.name}
                          </h3>
                        </div>

                        <ProgressRing
                          value={goalProgress}
                          size={50}
                          strokeWidth={5}
                          color={subject.color}
                          ariaLabel={`${subject.name} ${goalProgress}% weekly goal`}
                          label={
                            <span className="text-[11px] font-extrabold text-white tabular-nums">
                              {goalProgress}%
                            </span>
                          }
                        />
                      </div>

                      <div className="rounded-xl bg-white/8 border border-white/15 px-3 py-2.5 space-y-1">
                        <p className="text-sm font-extrabold text-white tabular-nums">
                          {hours}h / {subject.weeklyGoalHours}h
                        </p>
                        <p className="text-xs font-semibold text-white/90">
                          Weekly study goal
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-white/90">
                        <CalendarClock
                          className="w-4 h-4 shrink-0"
                          style={{ color: subject.color }}
                          aria-hidden="true"
                        />
                        {countdown ? (
                          <span>
                            {subject.examTitle
                              ? `${subject.examTitle}: `
                              : 'Exam: '}
                            <span
                              className={
                                countdown.isUrgent
                                  ? 'text-[#FDE047] font-extrabold'
                                  : 'text-white font-extrabold'
                              }
                            >
                              {countdown.label}
                            </span>
                          </span>
                        ) : (
                          <span>No exam scheduled</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditSubjectModal(subject)}
                          aria-label={`Edit ${subject.name}`}
                          className="flex-1 min-h-[44px] rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.deleteStudySubject(subject.id)}
                          aria-label={`Delete ${subject.name}`}
                          className="flex-1 min-h-[44px] rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500/35 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Back Face */}
                    <div
                      hidden={!isFlipped}
                      className={!isFlipped ? 'hidden' : 'space-y-3 min-w-0'}
                      style={{
                        transform: reducedMotion ? 'none' : 'rotateY(180deg)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white truncate">
                          {subject.name} · Notes &amp; Cards
                        </h3>
                        <span className="text-[11px] font-bold text-white/90 shrink-0">
                          {flashcards.length} cards
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor={`notes-${subject.id}`}
                          className="block text-[11px] font-bold uppercase tracking-wider text-white/90 mb-1"
                        >
                          Study notes
                          <span className="sr-only"> for {subject.name}</span>
                        </label>
                        <textarea
                          id={`notes-${subject.id}`}
                          rows={2}
                          value={subject.notes}
                          onChange={(e) =>
                            actions.updateStudySubject(subject.id, {
                              notes: e.target.value,
                            })
                          }
                          placeholder="Key formulas, chapters, or focus notes..."
                          className="w-full rounded-xl bg-white/12 border border-white/25 px-3 py-2 text-xs text-white placeholder:text-white/75"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-white/90">
                          Flashcards
                        </p>
                        <ul className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                          {flashcards.length === 0 ? (
                            <li className="text-xs text-white/90">
                              No flashcards yet.
                            </li>
                          ) : (
                            flashcards.map((fc) => (
                              <li
                                key={fc.id}
                                className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-1.5 flex items-start justify-between gap-2"
                              >
                                <div className="min-w-0 text-xs">
                                  <p className="font-bold text-white break-words">
                                    Q: {fc.front}
                                  </p>
                                  <p className="text-white/90 break-words">
                                    A: {fc.back}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteFlashcard(subject, fc.id)
                                  }
                                  aria-label={`Delete flashcard ${fc.front}`}
                                  className="min-w-[36px] min-h-[36px] rounded-full text-white/90 hover:bg-white/20 inline-flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                  <Trash2
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                              </li>
                            ))
                          )}
                        </ul>

                        <form
                          noValidate
                          onSubmit={(e) => handleAddFlashcard(subject, e)}
                          className="space-y-1.5 pt-1"
                        >
                          {cardError[subject.id] && (
                            <p
                              role="alert"
                              className="text-[11px] font-bold text-[#FDE047]"
                            >
                              {cardError[subject.id]}
                            </p>
                          )}
                          <input
                            type="text"
                            aria-label={`Flashcard front for ${subject.name}`}
                            placeholder="Front (question)..."
                            value={cardFrontDraft[subject.id] ?? ''}
                            onChange={(e) =>
                              setCardFrontDraft((prev) => ({
                                ...prev,
                                [subject.id]: e.target.value,
                              }))
                            }
                            className="w-full min-h-[36px] rounded-xl bg-white/12 border border-white/25 px-2.5 text-xs text-white placeholder:text-white/75"
                          />
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              aria-label={`Flashcard back for ${subject.name}`}
                              placeholder="Back (answer)..."
                              value={cardBackDraft[subject.id] ?? ''}
                              onChange={(e) =>
                                setCardBackDraft((prev) => ({
                                  ...prev,
                                  [subject.id]: e.target.value,
                                }))
                              }
                              className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white/12 border border-white/25 px-2.5 text-xs text-white placeholder:text-white/75"
                            />
                            <button
                              type="submit"
                              aria-label={`Add flashcard to ${subject.name}`}
                              className="min-h-[36px] rounded-xl bg-white text-[#5A0E31] px-2.5 text-xs font-extrabold cursor-pointer shrink-0"
                            >
                              Add
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>

                    {/* Flip Toggle Button (always visible) */}
                    <div
                      style={{
                        transform:
                          !reducedMotion && isFlipped
                            ? 'rotateY(180deg)'
                            : 'none',
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={isFlipped}
                        aria-label={
                          isFlipped
                            ? `Flip ${subject.name} to front`
                            : `Flip ${subject.name} card for details`
                        }
                        onClick={() =>
                          setFlippedMap((prev) => ({
                            ...prev,
                            [subject.id]: !prev[subject.id],
                          }))
                        }
                        className="w-full min-h-[44px] rounded-full bg-white/14 border border-white/25 px-4 py-2 text-xs font-bold text-white hover:bg-white/22 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isFlipped ? 'Front' : 'Flip card'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </Carousel>
        )}
      </GlassCard>

      {/* Middle Row: Focus Timer + Time-per-Subject Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Pomodoro & Stopwatch Timer */}
        <GlassCard
          as="section"
          aria-labelledby={timerHeadingId}
          delay={0.08}
          className="lg:col-span-5 space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer
                className="w-5 h-5 text-[var(--accent-pink)] shrink-0"
                aria-hidden="true"
              />
              <h2
                id={timerHeadingId}
                className="font-[var(--font-display)] text-lg font-extrabold text-white"
              >
                Focus Timer
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <PillButton
                size="sm"
                toggle
                active={timerMode === 'pomodoro'}
                onClick={() => handleSwitchMode('pomodoro')}
              >
                Pomodoro
              </PillButton>
              <PillButton
                size="sm"
                toggle
                active={timerMode === 'stopwatch'}
                onClick={() => handleSwitchMode('stopwatch')}
              >
                Stopwatch
              </PillButton>
            </div>
          </div>

          <div>
            <label
              htmlFor={timerSubjectSelectId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Study subject
            </label>
            <select
              id={timerSubjectSelectId}
              aria-label="Study subject"
              value={timerSubjectId}
              onChange={(e) => setTimerSubjectId(e.target.value)}
              disabled={state.studySubjects.length === 0}
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {state.studySubjects.length === 0 ? (
                <option value="" className="bg-[#5A0E31] text-white">
                  Add a subject first
                </option>
              ) : (
                state.studySubjects.map((s) => (
                  <option
                    key={s.id}
                    value={s.id}
                    className="bg-[#5A0E31] text-white"
                  >
                    {s.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/20 py-5 px-4 text-center space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-white/90">
              {timerMode === 'pomodoro' ? 'Pomodoro Focus Sprint' : 'Stopwatch'}
            </p>
            <div
              role="timer"
              aria-label="Study timer"
              className="font-[var(--font-display)] text-4xl sm:text-5xl font-extrabold text-white tabular-nums tracking-tight"
            >
              {formatTimerClock(displayedTimerSeconds)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isRunning ? (
              <PillButton
                variant="solid-white"
                size="md"
                onClick={handlePause}
                icon={<Pause className="w-4 h-4" aria-hidden="true" />}
                className="flex-1"
              >
                Pause
              </PillButton>
            ) : (
              <PillButton
                variant="solid-white"
                size="md"
                disabled={!timerSubjectId}
                onClick={handleStartOrResume}
                icon={<Play className="w-4 h-4" aria-hidden="true" />}
                className="flex-1"
              >
                {elapsedSeconds > 0 ? 'Resume' : 'Start'}
              </PillButton>
            )}

            <PillButton
              variant="glass"
              size="md"
              onClick={handleResetTimer}
              disabled={elapsedSeconds === 0 && !isRunning}
            >
              Reset
            </PillButton>

            {elapsedSeconds > 0 && (
              <PillButton
                variant="accent"
                size="md"
                onClick={handleLogTimerSession}
                disabled={!timerSubjectId}
              >
                Log Session
              </PillButton>
            )}
          </div>

          {timerStatus && (
            <p role="status" className="text-xs font-bold text-[#FCE7F3]">
              {timerStatus}
            </p>
          )}
        </GlassCard>

        {/* Time-per-Subject Recharts Chart */}
        <GlassCard
          as="section"
          aria-labelledby={chartHeadingId}
          delay={0.12}
          className="lg:col-span-7 space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id={chartHeadingId}
                className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
              >
                Time per Subject
              </h2>
              <p className="text-xs font-semibold text-white/90">
                Hours logged this week across subjects
              </p>
            </div>
            <span className="text-xs font-extrabold text-white tabular-nums">
              Total: {totalWeeklyHours}h
            </span>
          </div>

          {chartData.length === 0 ? (
            <p className="text-sm font-semibold text-white/90 py-8 text-center">
              Add a subject to visualize weekly study hours.
            </p>
          ) : (
            <div
              role="img"
              aria-label="Time per subject chart"
              style={{ width: '100%', height: 220 }}
              className="min-w-0 w-full"
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <XAxis
                    dataKey="name"
                    stroke="rgba(255,255,255,0.7)"
                    tick={{ fill: 'rgba(255,255,255,0.9)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="rgba(255,255,255,0.65)"
                    tick={{ fill: 'rgba(255,255,255,0.85)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="h"
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255, 255, 255, 0.08)' }}
                    contentStyle={{
                      backgroundColor: 'rgba(61, 7, 36, 0.94)',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      borderRadius: '14px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                    formatter={(value: number) => [`${value} h`, 'Logged']}
                  />
                  <Bar
                    dataKey="hours"
                    radius={[10, 10, 4, 4]}
                    maxBarSize={40}
                    isAnimationActive={!reducedMotion}
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Study Sessions Log */}
      <GlassCard
        as="section"
        aria-labelledby={sessionsHeadingId}
        delay={0.16}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen
              className="w-5 h-5 text-[var(--accent-pink)] shrink-0"
              aria-hidden="true"
            />
            <div>
              <h2
                id={sessionsHeadingId}
                className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
              >
                Study Sessions Log
              </h2>
              <p className="text-xs font-semibold text-white/90">
                {sortedSessions.length} logged{' '}
                {sortedSessions.length === 1 ? 'session' : 'sessions'}
              </p>
            </div>
          </div>

          <PillButton
            variant="glass"
            size="md"
            disabled={state.studySubjects.length === 0}
            onClick={openManualSessionModal}
            icon={<Plus className="w-4 h-4" aria-hidden="true" />}
          >
            Add Session
          </PillButton>
        </div>

        {sortedSessions.length === 0 ? (
          <p className="text-sm font-semibold text-white/90 py-3">
            No study sessions logged yet. Start the focus timer or add a manual
            session.
          </p>
        ) : (
          <ul className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {sortedSessions.map((session) => {
              const subj = subjectMap.get(session.subjectId);
              const subjName = subj?.name ?? 'Deleted subject';
              const subjColor = subj?.color ?? '#FF7AB8';

              return (
                <li
                  key={session.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white/8 border border-white/15 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: subjColor }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {subjName}
                      </p>
                      <p className="text-xs font-semibold text-white/90 tabular-nums">
                        {formatDisplayDate(session.date)} ·{' '}
                        {session.durationMin}m ·{' '}
                        <span className="capitalize">{session.mode}</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Delete ${subjName} session on ${session.date}`}
                    onClick={() => actions.deleteStudySession(session.id)}
                    className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-rose-500/35 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </GlassCard>

      {/* Add / Edit Subject Modal */}
      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title={editingSubject ? 'Edit Subject' : 'Add Subject'}
        subtitle="Set weekly focus goals and upcoming exam dates"
      >
        <form noValidate onSubmit={handleSaveSubject} className="space-y-4">
          {subjFormError && (
            <p
              role="alert"
              className="rounded-xl bg-rose-500/30 border border-rose-200/40 px-3.5 py-2 text-xs font-bold text-white"
            >
              {subjFormError}
            </p>
          )}

          <div>
            <label
              htmlFor={subjNameInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Subject name
            </label>
            <input
              id={subjNameInputId}
              type="text"
              value={subjName}
              onChange={(e) => {
                setSubjName(e.target.value);
                if (subjFormError) setSubjFormError(null);
              }}
              placeholder="e.g. Organic Chemistry 2027"
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-semibold text-white placeholder:text-white/75"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={subjGoalInputId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Weekly goal (hours)
              </label>
              <input
                id={subjGoalInputId}
                type="number"
                step="0.5"
                min="0"
                value={subjGoalDraft}
                onChange={(e) => {
                  setSubjGoalDraft(e.target.value);
                  if (subjFormError) setSubjFormError(null);
                }}
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
              />
            </div>

            <div>
              <label
                htmlFor={subjExamDateInputId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Exam date (optional)
              </label>
              <input
                id={subjExamDateInputId}
                type="date"
                value={subjExamDate}
                onChange={(e) => setSubjExamDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={subjExamTitleInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Exam title (optional)
            </label>
            <input
              id={subjExamTitleInputId}
              type="text"
              value={subjExamTitle}
              onChange={(e) => setSubjExamTitle(e.target.value)}
              placeholder="e.g. Midterm Assessment"
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-semibold text-white placeholder:text-white/75"
            />
          </div>

          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5">
              Color
            </span>
            <div
              role="radiogroup"
              aria-label="Subject color"
              className="flex flex-wrap gap-2"
            >
              {SUBJECT_COLORS.map((c) => {
                const selected = subjColor === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={c.label}
                    onClick={() => setSubjColor(c.hex)}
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

          <div className="flex items-center justify-end gap-2 pt-2">
            <PillButton
              variant="glass"
              size="md"
              onClick={() => setSubjectModalOpen(false)}
            >
              Cancel
            </PillButton>
            <PillButton type="submit" variant="solid-white" size="md">
              Save Subject
            </PillButton>
          </div>
        </form>
      </Modal>

      {/* Manual Study Session Modal */}
      <Modal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Add Study Session"
        subtitle="Log offline reading or review time"
      >
        <form noValidate onSubmit={handleSaveManualSession} className="space-y-4">
          <div>
            <label
              htmlFor={manualSubjSelectId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Subject
            </label>
            <select
              id={manualSubjSelectId}
              value={manualSubjectId}
              onChange={(e) => setManualSubjectId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white cursor-pointer"
            >
              {state.studySubjects.map((s) => (
                <option
                  key={s.id}
                  value={s.id}
                  className="bg-[#5A0E31] text-white"
                >
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={manualDurationInputId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Duration (minutes)
              </label>
              <input
                id={manualDurationInputId}
                type="number"
                min={1}
                value={manualDurationDraft}
                onChange={(e) => setManualDurationDraft(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
              />
            </div>

            <div>
              <label
                htmlFor={manualDateInputId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Date
              </label>
              <input
                id={manualDateInputId}
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <PillButton
              variant="glass"
              size="md"
              onClick={() => setManualModalOpen(false)}
            >
              Cancel
            </PillButton>
            <PillButton type="submit" variant="solid-white" size="md">
              Save Session
            </PillButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
