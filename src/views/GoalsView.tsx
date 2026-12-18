import React, { useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { GoalsIcon } from '../components/icons/GlossyIcons';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';
import { GlassCard } from '../components/ui/GlassCard';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { ProgressRing } from '../components/ui/ProgressRing';
import { SparklesBurst } from '../components/ui/SparklesBurst';
import { usePrefersReducedMotion } from '../components/ui/usePrefersReducedMotion';
import { usePlanner } from '../store/PlannerContext';
import { LIFE_AREA_META } from '../store/seed';
import {
  get2027GoalsProgress,
  getLifeWheelSummary,
  LIFE_AREA_ORDER,
} from '../store/selectors';
import type { Goal2027Item, HabitItem, LifeAreaId } from '../types/planner';
import { toLocalDateKey } from '../utils/date';

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlicePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarToCartesian(cx, cy, outerR, startDeg);
  const p2 = polarToCartesian(cx, cy, outerR, endDeg);
  const p3 = polarToCartesian(cx, cy, innerR, endDeg);
  const p4 = polarToCartesian(cx, cy, innerR, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const GoalsView: React.FC = () => {
  const { state, setActiveSection, actions } = usePlanner();
  const reducedMotion = usePrefersReducedMotion();

  const todayKey = toLocalDateKey(new Date());

  const heroHeadingId = useId();
  const wheelHeadingId = useId();
  const top10HeadingId = useId();
  const otherGoalsHeadingId = useId();
  const shortcutsHeadingId = useId();
  const goalTitleInputId = useId();
  const goalAreaSelectId = useId();
  const goalQuarterSelectId = useId();
  const goalNotesInputId = useId();
  const goalHabitSelectId = useId();
  const goalTop10CheckboxId = useId();
  const promoteSelectId = useId();

  const goalsProgress = useMemo(
    () => get2027GoalsProgress(state),
    [state]
  );
  const lifeWheelSummary = useMemo(
    () => getLifeWheelSummary(state),
    [state]
  );

  const habitMap = useMemo(() => {
    const map = new Map<string, HabitItem>();
    for (const h of state.habits) {
      map.set(h.id, h);
    }
    return map;
  }, [state.habits]);

  // Selected Life Wheel slice
  const [selectedArea, setSelectedArea] = useState<LifeAreaId>('body');
  const selectedIndex = LIFE_AREA_ORDER.indexOf(selectedArea);
  const sliceAngle = 360 / LIFE_AREA_ORDER.length;
  const wheelRotationDeg = -selectedIndex * sliceAngle;

  const selectedSummary = useMemo(
    () =>
      lifeWheelSummary.find((item) => item.area === selectedArea) ??
      lifeWheelSummary[0],
    [lifeWheelSummary, selectedArea]
  );

  const selectedAreaLinkedHabits = useMemo(() => {
    const seen = new Set<string>();
    const habits: HabitItem[] = [];
    for (const goal of selectedSummary.goals) {
      for (const hid of goal.linkedHabitIds) {
        if (!seen.has(hid)) {
          const habit = habitMap.get(hid);
          if (habit) {
            seen.add(hid);
            habits.push(habit);
          }
        }
      }
    }
    // Also include habits directly tagged with this life area
    for (const habit of state.habits) {
      if (habit.lifeArea === selectedArea && !seen.has(habit.id)) {
        seen.add(habit.id);
        habits.push(habit);
      }
    }
    return habits;
  }, [selectedSummary.goals, habitMap, state.habits, selectedArea]);

  // Sparkle bursts on goal completion
  const [burstKeys, setBurstKeys] = useState<Record<string, number>>({});

  // Goal lists
  const top10Goals = useMemo(
    () =>
      state.goals2027
        .filter((g) => g.isTop10)
        .sort((a, b) => (a.top10Rank ?? 999) - (b.top10Rank ?? 999)),
    [state.goals2027]
  );

  const nonTop10Goals = useMemo(
    () => state.goals2027.filter((g) => !g.isTop10),
    [state.goals2027]
  );

  const isTop10Full = top10Goals.length >= 10;

  const [promoteGoalId, setPromoteGoalId] = useState<string>('');

  // Goal CRUD Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal2027Item | null>(null);
  const canAssignTop10InModal = !isTop10Full || Boolean(editingGoal?.isTop10);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalLifeArea, setGoalLifeArea] = useState<LifeAreaId>('body');
  const [goalQuarter, setGoalQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>(
    'Q1'
  );
  const [goalNotes, setGoalNotes] = useState('');
  const [goalLinkedHabitIds, setGoalLinkedHabitIds] = useState<string[]>([]);
  const [goalIsTop10, setGoalIsTop10] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openAddGoalModal = (defaultTop10 = false, defaultArea?: LifeAreaId) => {
    setEditingGoal(null);
    setGoalTitle('');
    setGoalLifeArea(defaultArea ?? selectedArea);
    setGoalQuarter('Q1');
    setGoalNotes('');
    setGoalLinkedHabitIds([]);
    setGoalIsTop10(defaultTop10 && !isTop10Full);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditGoalModal = (goal: Goal2027Item) => {
    setEditingGoal(goal);
    setGoalTitle(goal.title);
    setGoalLifeArea(goal.lifeArea);
    setGoalQuarter(goal.targetQuarter ?? 'Q1');
    setGoalNotes(goal.notes ?? '');
    setGoalLinkedHabitIds(
      goal.linkedHabitIds.filter((id) => habitMap.has(id))
    );
    setGoalIsTop10(goal.isTop10);
    setFormError(null);
    setModalOpen(true);
  };

  const handleToggleLinkedHabitInForm = (habitId: string) => {
    setGoalLinkedHabitIds((prev) =>
      prev.includes(habitId)
        ? prev.filter((id) => id !== habitId)
        : [...prev, habitId]
    );
  };

  const handleSelectLinkedHabitInForm = (habitId: string) => {
    if (!habitId) {
      setGoalLinkedHabitIds([]);
      return;
    }
    setGoalLinkedHabitIds((prev) =>
      prev.includes(habitId) ? prev : [habitId, ...prev]
    );
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = goalTitle.trim();
    if (!cleanTitle) {
      setFormError('Please enter a goal title.');
      return;
    }

    const validLinkedIds = goalLinkedHabitIds.filter((id) => habitMap.has(id));
    const cleanNotes = goalNotes.trim() || undefined;
    const effectiveIsTop10 =
      goalIsTop10 && (Boolean(editingGoal?.isTop10) || top10Goals.length < 10);

    if (editingGoal) {
      actions.updateGoal(editingGoal.id, {
        title: cleanTitle,
        lifeArea: goalLifeArea,
        targetQuarter: goalQuarter,
        notes: cleanNotes,
        linkedHabitIds: validLinkedIds,
        isTop10: effectiveIsTop10,
        top10Rank: effectiveIsTop10
          ? editingGoal.top10Rank ?? top10Goals.length + 1
          : undefined,
      });
    } else {
      actions.addGoal({
        title: cleanTitle,
        lifeArea: goalLifeArea,
        targetQuarter: goalQuarter,
        notes: cleanNotes,
        linkedHabitIds: validLinkedIds,
        isTop10: effectiveIsTop10,
        top10Rank: effectiveIsTop10 ? top10Goals.length + 1 : undefined,
        done: false,
        progress: 0,
      });
    }

    setFormError(null);
    setModalOpen(false);
  };

  const handleToggleGoal = (goal: Goal2027Item) => {
    const willBeDone = !goal.done;
    actions.toggleGoal(goal.id);
    if (willBeDone) {
      setBurstKeys((prev) => ({
        ...prev,
        [goal.id]: (prev[goal.id] ?? 0) + 1,
      }));
    }
  };

  const handlePromoteToTop10 = () => {
    if (top10Goals.length >= 10) return;
    const targetId = promoteGoalId || nonTop10Goals[0]?.id;
    if (!targetId) return;
    actions.updateGoal(targetId, {
      isTop10: true,
      top10Rank: top10Goals.length + 1,
    });
    setPromoteGoalId('');
  };

  const renderGoalCard = (goal: Goal2027Item, rankNumber?: number) => {
    const areaMeta = LIFE_AREA_META[goal.lifeArea];
    const validLinkedHabits = goal.linkedHabitIds
      .map((hid) => habitMap.get(hid))
      .filter((h): h is HabitItem => Boolean(h));

    return (
      <article
        key={goal.id}
        className="relative rounded-2xl bg-white/10 border border-white/20 p-4 space-y-3 min-w-0 max-w-full"
      >
        <SparklesBurst triggerKey={burstKeys[goal.id] ?? 0} />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {rankNumber !== undefined && (
              <span className="w-7 h-7 rounded-full bg-white text-[#5A0E31] text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5">
                {rankNumber}
              </span>
            )}

            <input
              type="checkbox"
              checked={goal.done}
              onChange={() => handleToggleGoal(goal)}
              aria-label={`Mark ${goal.title} complete`}
              className="w-5 h-5 mt-1 rounded accent-[#FF7AB8] shrink-0 cursor-pointer"
            />

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-[#3D0724]"
                  style={{ backgroundColor: areaMeta.color }}
                >
                  {areaMeta.label}
                </span>
                {goal.targetQuarter && (
                  <span className="rounded-full bg-white/15 border border-white/20 px-2 py-0.5 text-[11px] font-bold text-white">
                    {goal.targetQuarter}
                  </span>
                )}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    goal.done
                      ? 'bg-emerald-300 text-[#1F0718]'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  {goal.done ? 'Completed' : 'In progress'}
                </span>
              </div>

              <h3
                className={`font-[var(--font-display)] text-base font-extrabold break-words ${
                  goal.done ? 'line-through text-white/90' : 'text-white'
                }`}
              >
                {goal.title}
              </h3>

              {goal.notes && (
                <p className="text-xs font-medium text-white/90 break-words">
                  {goal.notes}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openEditGoalModal(goal)}
              aria-label={`Edit ${goal.title}`}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 border border-white/20 px-3 text-xs font-bold text-white hover:bg-white/20 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            {goal.isTop10 && (
              <button
                type="button"
                onClick={() =>
                  actions.updateGoal(goal.id, { isTop10: false })
                }
                aria-label={`Remove ${goal.title} from Top 10`}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 border border-white/20 px-3 text-xs font-bold text-white hover:bg-white/20 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>Remove Top 10</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => actions.deleteGoal(goal.id)}
              aria-label={`Delete ${goal.title}`}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 border border-white/20 px-3 text-xs font-bold text-white hover:bg-rose-500/35 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        </div>

        {/* Linked Habits Row */}
        {validLinkedHabits.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/12">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
              Linked habits:
            </span>
            {validLinkedHabits.map((habit) => {
              const isDoneToday = habit.completedDates.includes(todayKey);
              return (
                <button
                  key={habit.id}
                  type="button"
                  aria-pressed={isDoneToday}
                  onClick={() => actions.toggleHabitDate(habit.id, todayKey)}
                  className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                    isDoneToday
                      ? 'bg-white text-[#5A0E31] border-white'
                      : 'bg-white/12 text-white border-white/25 hover:bg-white/20'
                  }`}
                >
                  <span aria-hidden="true">{habit.icon}</span>
                  <span>{habit.title}</span>
                  <span className="opacity-90">
                    · {isDoneToday ? 'Done today' : 'Not done today'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full overflow-x-hidden">
      {/* Hero + Overall 2027 Progress */}
      <GlassCard
        variant="elevated"
        as="section"
        aria-labelledby={heroHeadingId}
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <GoalsIcon size={38} className="shrink-0" />
            <div className="min-w-0">
              <h1
                id={heroHeadingId}
                className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
              >
                2027 Dream Goals
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-white/90">
                {goalsProgress.completed} / {goalsProgress.total} goals
                completed · Just Dish&apos;s Things
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <ProgressRing
              value={goalsProgress.percent}
              size={92}
              strokeWidth={9}
              gradient={['#FF7AB8', '#FFFFFF']}
              ariaLabel={`2027 goals progress ${goalsProgress.percent}%`}
              label={
                <DotMatrixNumber
                  value={goalsProgress.percent}
                  unit="%"
                  size="sm"
                  ariaLabel={`${goalsProgress.percent}%`}
                />
              }
            />

            <PillButton
              variant="solid-white"
              size="md"
              onClick={() => openAddGoalModal(false)}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Goal
            </PillButton>
          </div>
        </div>
      </GlassCard>

      {/* Interactive 7-Slice Life Wheel */}
      <GlassCard
        as="section"
        aria-labelledby={wheelHeadingId}
        delay={0.04}
        className="space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id={wheelHeadingId}
              className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
            >
              2027 Life Wheel
            </h2>
            <p className="text-xs font-semibold text-white/90">
              Select any of the 7 life areas to inspect goals and check off
              linked habits
            </p>
          </div>
        </div>

        {/* Accessible 7-slice selector buttons */}
        <div
          role="group"
          aria-label="Life wheel areas"
          className="flex flex-wrap gap-2"
        >
          {lifeWheelSummary.map((item) => {
            const isSelected = item.area === selectedArea;
            const meta = LIFE_AREA_META[item.area];
            return (
              <button
                key={item.area}
                type="button"
                aria-pressed={isSelected}
                aria-label={meta.label}
                onClick={() => setSelectedArea(item.area)}
                className={`min-h-[44px] rounded-full px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer border ${
                  isSelected
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] border-white shadow-[var(--pill-active-shadow)]'
                    : 'bg-white/12 text-white border-white/25 hover:bg-white/20'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span>{meta.label}</span>
                <span className="text-[11px] opacity-90 tabular-nums">
                  {item.percent}%
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center min-w-0">
          {/* Rotating SVG Wheel */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center min-w-0">
            <div className="relative w-full max-w-[280px] aspect-square flex items-center justify-center">
              {/* Top active pointer */}
              <div
                aria-hidden="true"
                className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[8px] border-r-[8px] border-t-[12px] border-l-transparent border-r-transparent border-t-white drop-shadow"
              />

              <svg
                viewBox="0 0 320 320"
                aria-label="Interactive 7-slice 2027 Life Wheel"
                className="w-full h-auto max-w-full"
              >
                <g
                  style={{
                    transformOrigin: '160px 160px',
                    transform: `rotate(${wheelRotationDeg}deg)`,
                    transition: reducedMotion
                      ? 'none'
                      : 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {lifeWheelSummary.map((item, idx) => {
                    const startDeg = idx * sliceAngle - 90 - sliceAngle / 2;
                    const endDeg = startDeg + sliceAngle;
                    const midDeg = (startDeg + endDeg) / 2;
                    const isSelected = item.area === selectedArea;
                    const labelPos = polarToCartesian(160, 160, 102, midDeg);
                    const path = describeSlicePath(
                      160,
                      160,
                      isSelected ? 148 : 140,
                      52,
                      startDeg + 1.5,
                      endDeg - 1.5
                    );

                    return (
                      <g
                        key={item.area}
                        onClick={() => setSelectedArea(item.area)}
                        className="cursor-pointer"
                      >
                        <path
                          d={path}
                          fill={item.color}
                          fillOpacity={isSelected ? 0.96 : 0.68}
                          stroke="#FFFFFF"
                          strokeWidth={isSelected ? 2.5 : 1.2}
                        />
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#2D071D"
                          fontSize="12"
                          fontWeight="800"
                          transform={`rotate(${-wheelRotationDeg}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {item.label}
                        </text>
                      </g>
                    );
                  })}
                </g>

                <circle
                  cx="160"
                  cy="160"
                  r="46"
                  fill="#4A0928"
                  stroke="rgba(255,255,255,0.6)"
                  strokeWidth="2"
                />
                <text
                  x="160"
                  y="154"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="14"
                  fontWeight="800"
                >
                  2027
                </text>
                <text
                  x="160"
                  y="173"
                  textAnchor="middle"
                  fill="#FCE7F3"
                  fontSize="12"
                  fontWeight="700"
                >
                  {selectedSummary.percent}%
                </text>
              </svg>
            </div>
          </div>

          {/* Selected Life Area Detail Panel */}
          <div className="lg:col-span-7 rounded-2xl bg-white/10 border border-white/20 p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: selectedSummary.color }}
                    aria-hidden="true"
                  />
                  <h3 className="font-[var(--font-display)] text-xl font-extrabold text-white">
                    {selectedSummary.label}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm font-medium text-white/90">
                  {LIFE_AREA_META[selectedSummary.area].description}
                </p>
              </div>

              <span className="rounded-full bg-white text-[#5A0E31] px-3 py-1 text-xs font-extrabold tabular-nums shrink-0">
                {selectedSummary.percent}% · {selectedSummary.completedCount}/
                {selectedSummary.goals.length} goals
              </span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-white/90">
                Goals in {selectedSummary.label}
              </p>
              {selectedSummary.goals.length === 0 ? (
                <div className="rounded-xl bg-white/8 border border-white/15 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white/90">
                    No goals in {selectedSummary.label} yet.
                  </span>
                  <PillButton
                    size="sm"
                    variant="glass"
                    onClick={() => openAddGoalModal(false, selectedArea)}
                  >
                    Add {selectedSummary.label} Goal
                  </PillButton>
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {selectedSummary.goals.map((g) => (
                    <li
                      key={g.id}
                      className="rounded-xl bg-white/8 border border-white/15 px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-white"
                    >
                      <span
                        className={`break-words ${
                          g.done ? 'line-through text-white/85' : ''
                        }`}
                      >
                        {g.title}
                      </span>
                      <span className="shrink-0 font-extrabold text-[#FCE7F3]">
                        {g.done ? 'Done' : g.targetQuarter ?? '2027'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-white/90">
                Linked habits in {selectedSummary.label}
              </p>
              {selectedAreaLinkedHabits.length === 0 ? (
                <p className="text-xs font-medium text-white/90">
                  No habits linked to {selectedSummary.label} goals yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedAreaLinkedHabits.map((habit) => {
                    const isDoneToday = habit.completedDates.includes(todayKey);
                    return (
                      <button
                        key={habit.id}
                        type="button"
                        aria-pressed={isDoneToday}
                        onClick={() =>
                          actions.toggleHabitDate(habit.id, todayKey)
                        }
                        className={`min-h-[44px] rounded-full px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer border ${
                          isDoneToday
                            ? 'bg-white text-[#5A0E31] border-white'
                            : 'bg-white/12 text-white border-white/25 hover:bg-white/20'
                        }`}
                      >
                        <span aria-hidden="true">{habit.icon}</span>
                        <span>{habit.title}</span>
                        <span>
                          · {isDoneToday ? 'Done today' : 'Check off'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Top 10 for 2027 */}
      <GlassCard
        as="section"
        aria-labelledby={top10HeadingId}
        delay={0.08}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Star
              className="w-5 h-5 text-[#FDE047] shrink-0"
              aria-hidden="true"
            />
            <div>
              <h2
                id={top10HeadingId}
                className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
              >
                Top 10 for 2027
              </h2>
              <p className="text-xs font-semibold text-white/90">
                Your highest-leverage 2027 milestones ({top10Goals.length}/10)
                {isTop10Full ? ' · Top 10 full (10/10)' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {nonTop10Goals.length > 0 && top10Goals.length < 10 && (
              <div className="flex items-center gap-1.5">
                <label htmlFor={promoteSelectId} className="sr-only">
                  Promote existing goal to Top 10
                </label>
                <select
                  id={promoteSelectId}
                  value={promoteGoalId || nonTop10Goals[0].id}
                  onChange={(e) => setPromoteGoalId(e.target.value)}
                  className="min-h-[44px] rounded-full bg-white/12 border border-white/25 px-3 text-xs font-bold text-white cursor-pointer max-w-[190px]"
                >
                  {nonTop10Goals.map((g) => (
                    <option
                      key={g.id}
                      value={g.id}
                      className="bg-[#5A0E31] text-white"
                    >
                      {g.title}
                    </option>
                  ))}
                </select>
                <PillButton
                  variant="glass"
                  size="md"
                  onClick={handlePromoteToTop10}
                >
                  Promote
                </PillButton>
              </div>
            )}

            <PillButton
              variant="solid-white"
              size="md"
              disabled={isTop10Full}
              onClick={() => openAddGoalModal(true)}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Top 10 Goal
            </PillButton>
          </div>
        </div>

        {top10Goals.length === 0 ? (
          <p className="text-sm font-semibold text-white/90 py-3">
            No Top 10 goals pinned yet. Add or promote a goal to your 2027 Top
            10 list.
          </p>
        ) : (
          <ol className="space-y-3">
            {top10Goals
              .slice(0, 10)
              .map((goal, idx) => (
                <li key={goal.id}>{renderGoalCard(goal, idx + 1)}</li>
              ))}
          </ol>
        )}
      </GlassCard>

      {/* Additional 2027 Goals */}
      <GlassCard
        as="section"
        aria-labelledby={otherGoalsHeadingId}
        delay={0.12}
        className="space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles
              className="w-5 h-5 text-[var(--accent-pink)] shrink-0"
              aria-hidden="true"
            />
            <div>
              <h2
                id={otherGoalsHeadingId}
                className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
              >
                All Additional 2027 Goals
              </h2>
              <p className="text-xs font-semibold text-white/90">
                Supporting milestones across your 7 life areas
              </p>
            </div>
          </div>
          <span className="rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-bold text-white tabular-nums">
            {nonTop10Goals.length}{' '}
            {nonTop10Goals.length === 1 ? 'goal' : 'goals'}
          </span>
        </div>

        {nonTop10Goals.length === 0 ? (
          <p className="text-sm font-semibold text-white/90 py-2">
            All of your 2027 goals are currently highlighted in Top 10 above.
          </p>
        ) : (
          <div className="space-y-3">
            {nonTop10Goals.map((goal) => renderGoalCard(goal))}
          </div>
        )}
      </GlassCard>

      {/* 2027 Planning Shortcuts */}
      <GlassCard
        as="section"
        aria-labelledby={shortcutsHeadingId}
        delay={0.16}
        className="space-y-3 min-w-0"
      >
        <h2
          id={shortcutsHeadingId}
          className="font-[var(--font-display)] text-base sm:text-lg font-extrabold text-white"
        >
          2027 Planning Shortcuts
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <PillButton
            variant="glass"
            size="md"
            onClick={() => setActiveSection('habits')}
            icon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          >
            Open Habits
          </PillButton>
          <PillButton
            variant="glass"
            size="md"
            onClick={() => setActiveSection('week')}
            icon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          >
            Plan in My Week
          </PillButton>
          <PillButton
            variant="glass"
            size="md"
            onClick={() => setActiveSection('today')}
            icon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          >
            Go to Today
          </PillButton>
          <PillButton
            variant="glass"
            size="md"
            onClick={() => setActiveSection('study')}
            icon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          >
            Open Study
          </PillButton>
        </div>
      </GlassCard>

      {/* Add / Edit Goal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit 2027 Goal' : 'Add 2027 Goal'}
        subtitle="Connect your 2027 dreams to daily habits"
      >
        <form noValidate onSubmit={handleSaveGoal} className="space-y-4">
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
              htmlFor={goalTitleInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Goal title
            </label>
            <input
              id={goalTitleInputId}
              type="text"
              value={goalTitle}
              onChange={(e) => {
                setGoalTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. Publish 2027 Design Portfolio"
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-semibold text-white placeholder:text-white/75"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={goalAreaSelectId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Life Area
              </label>
              <select
                id={goalAreaSelectId}
                value={goalLifeArea}
                onChange={(e) => setGoalLifeArea(e.target.value as LifeAreaId)}
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white cursor-pointer"
              >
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

            <div>
              <label
                htmlFor={goalQuarterSelectId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Target Quarter
              </label>
              <select
                id={goalQuarterSelectId}
                value={goalQuarter}
                onChange={(e) =>
                  setGoalQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')
                }
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white cursor-pointer"
              >
                {QUARTERS.map((q) => (
                  <option
                    key={q}
                    value={q}
                    className="bg-[#5A0E31] text-white"
                  >
                    {q} 2027
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={goalHabitSelectId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Link habit
            </label>
            <select
              id={goalHabitSelectId}
              aria-label="Link habit"
              value={goalLinkedHabitIds[0] ?? ''}
              onChange={(e) => handleSelectLinkedHabitInForm(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white cursor-pointer"
            >
              <option value="" className="bg-[#5A0E31] text-white">
                None
              </option>
              {state.habits.map((h) => (
                <option
                  key={h.id}
                  value={h.id}
                  className="bg-[#5A0E31] text-white"
                >
                  {h.title}
                </option>
              ))}
            </select>

            {state.habits.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {state.habits.map((habit) => {
                  const checked = goalLinkedHabitIds.includes(habit.id);
                  return (
                    <label
                      key={habit.id}
                      className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-bold text-white cursor-pointer min-h-[36px]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          handleToggleLinkedHabitInForm(habit.id)
                        }
                        className="w-4 h-4 rounded accent-[#FF7AB8] cursor-pointer"
                      />
                      <span>
                        {habit.icon} {habit.title}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor={goalNotesInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Notes (optional)
            </label>
            <textarea
              id={goalNotesInputId}
              rows={2}
              value={goalNotes}
              onChange={(e) => setGoalNotes(e.target.value)}
              placeholder="Milestones, motivation, or action steps..."
              className="w-full rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm text-white placeholder:text-white/75"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={goalTop10CheckboxId}
              className={`flex items-center gap-2.5 rounded-xl bg-white/10 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white min-h-[44px] ${
                canAssignTop10InModal
                  ? 'cursor-pointer'
                  : 'opacity-60 cursor-not-allowed'
              }`}
            >
              <input
                id={goalTop10CheckboxId}
                type="checkbox"
                checked={goalIsTop10}
                disabled={!canAssignTop10InModal}
                onChange={(e) => setGoalIsTop10(e.target.checked)}
                className="w-4 h-4 rounded accent-[#FF7AB8] cursor-pointer disabled:cursor-not-allowed"
              />
              <Check
                className="w-4 h-4 text-[#FDE047] shrink-0"
                aria-hidden="true"
              />
              <span>Top 10 for 2027</span>
            </label>
            {!canAssignTop10InModal && (
              <p className="text-xs font-semibold text-[#FCE7F3] px-1">
                Top 10 full (10/10). Remove a goal from Top 10 before pinning
                another.
              </p>
            )}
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
              Save
            </PillButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
