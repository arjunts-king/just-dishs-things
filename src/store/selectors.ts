import type {
  CalendarEvent,
  DailyLog,
  Goal2027Item,
  HabitItem,
  LifeAreaId,
  MedalItem,
  PlannerState,
  StudySubject,
} from '../types/planner';
import {
  addDaysKey,
  getPastDateKeys,
  getWeekDates,
  parseLocalDateKey,
  toLocalDateKey,
} from '../utils/date';
import { createEmptyDailyLog, LIFE_AREA_META } from './seed';

export const LIFE_AREA_ORDER: LifeAreaId[] = [
  'body',
  'mind',
  'money',
  'love',
  'family',
  'work',
  'growth',
];

export function getDailyLog(state: PlannerState, dateKey: string): DailyLog {
  return (
    state.dailyLogs[dateKey] ??
    createEmptyDailyLog(dateKey, state.dailyLogs[toLocalDateKey()]?.readingBook)
  );
}

export function getHydrationPercent(
  state: PlannerState,
  dateKey: string
): number {
  const log = getDailyLog(state, dateKey);
  const goal = Math.max(1, state.profile.dailyWaterGoalMl);
  return Math.min(100, Math.max(0, Math.round((log.waterMl / goal) * 100)));
}

export interface ParsedTop3Slot {
  text: string;
  done: boolean;
}

const TOP3_DONE_PREFIX = '[x] ';
const TOP3_ESCAPED_UNDONE_PREFIX = '\u2060[ ] ';

export function parseTop3Slot(raw: string | undefined): ParsedTop3Slot {
  const value = raw ?? '';
  if (value.startsWith(TOP3_ESCAPED_UNDONE_PREFIX)) {
    return { text: value.slice(TOP3_ESCAPED_UNDONE_PREFIX.length), done: false };
  }
  if (value.startsWith(TOP3_DONE_PREFIX)) {
    return { text: value.slice(TOP3_DONE_PREFIX.length), done: true };
  }
  return { text: value, done: false };
}

export function serializeTop3Slot(text: string, done: boolean): string {
  const clean = text.trim();
  if (!clean) return '';
  if (done) {
    return `${TOP3_DONE_PREFIX}${clean}`;
  }
  if (
    clean.startsWith(TOP3_DONE_PREFIX) ||
    clean.startsWith(TOP3_ESCAPED_UNDONE_PREFIX)
  ) {
    return `${TOP3_ESCAPED_UNDONE_PREFIX}${clean}`;
  }
  return clean;
}

export function getTodayCompletionPercent(
  state: PlannerState,
  dateKey: string
): number {
  const log = getDailyLog(state, dateKey);

  const todoRatio =
    log.todos.length > 0
      ? log.todos.filter((t) => t.done).length / log.todos.length
      : 0;

  const waterRatio = Math.min(
    1,
    Math.max(0, log.waterMl / Math.max(1, state.profile.dailyWaterGoalMl))
  );

  const activeSuppIds = new Set(state.supplements.map((s) => s.id));
  const takenSuppCount = log.supplementsTakenIds.filter((id) =>
    activeSuppIds.has(id)
  ).length;
  const suppRatio =
    state.supplements.length > 0
      ? Math.min(1, takenSuppCount / state.supplements.length)
      : 1;

  const stepsRatio = Math.min(
    1,
    Math.max(0, log.steps / Math.max(1, state.profile.dailyStepsGoal))
  );

  const readingRatio = Math.min(
    1,
    Math.max(
      0,
      log.readingPages / Math.max(1, state.profile.dailyReadingGoalPages)
    )
  );
  const activeWindDownIds = new Set(state.windDownChecklist.map((w) => w.id));
  const doneWindDownCount = log.windDownDoneIds.filter((id) =>
    activeWindDownIds.has(id)
  ).length;
  const windDownRatio =
    state.windDownChecklist.length > 0
      ? Math.min(1, doneWindDownCount / state.windDownChecklist.length)
      : 0;
  const readingAndWindDown = (readingRatio + windDownRatio) / 2;

  const baseScore =
    todoRatio * 40 +
    waterRatio * 25 +
    suppRatio * 15 +
    stepsRatio * 10 +
    readingAndWindDown * 10;

  const activeTop3 = [0, 1, 2]
    .map((idx) => parseTop3Slot(log.top3[idx]))
    .filter((slot) => slot.text.trim().length > 0);
  const top3Ratio =
    activeTop3.length > 0
      ? activeTop3.filter((slot) => slot.done).length / activeTop3.length
      : 0;

  const score =
    activeTop3.length > 0 ? baseScore * 0.85 + top3Ratio * 15 : baseScore;

  return Math.min(100, Math.max(0, Math.round(score)));
}

export function getSugarFreeStreak(
  state: PlannerState,
  anchorDateKey: string
): number {
  let streak = 0;
  let cursor = anchorDateKey;
  for (let i = 0; i < 365; i += 1) {
    const log = state.dailyLogs[cursor];
    if (!log || !log.sugarFreeDay) {
      break;
    }
    streak += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return streak;
}

export function getHabitStreak(
  habit: HabitItem,
  anchorDateKey: string
): number {
  const completed = new Set(habit.completedDates);
  let cursor = completed.has(anchorDateKey)
    ? anchorDateKey
    : addDaysKey(anchorDateKey, -1);

  if (!completed.has(cursor)) {
    return 0;
  }

  let streak = 0;
  for (let i = 0; i < 365; i += 1) {
    if (!completed.has(cursor)) {
      break;
    }
    streak += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return streak;
}

export function getHabitOfTheWeek(
  state: PlannerState,
  anchorDateKey: string
): { habit: HabitItem; completionsLast7Days: number; rate: number } | null {
  if (state.habits.length === 0) return null;
  const windowKeys = new Set(getPastDateKeys(anchorDateKey, 7));

  let best: {
    habit: HabitItem;
    completionsLast7Days: number;
    rate: number;
    streak: number;
  } | null = null;

  for (const habit of state.habits) {
    let completions = 0;
    for (const d of habit.completedDates) {
      if (windowKeys.has(d)) completions += 1;
    }
    const target = Math.max(1, habit.targetDaysPerWeek);
    const rate = completions / target;
    const streak = getHabitStreak(habit, anchorDateKey);

    if (
      !best ||
      rate > best.rate ||
      (rate === best.rate && streak > best.streak)
    ) {
      best = {
        habit,
        completionsLast7Days: completions,
        rate,
        streak,
      };
    }
  }

  return best
    ? {
        habit: best.habit,
        completionsLast7Days: best.completionsLast7Days,
        rate: best.rate,
      }
    : null;
}

export function getMonthlyHabitHeatmap(
  habit: HabitItem,
  year: number,
  monthIndex0: number
): Array<{ dateKey: string; day: number; completed: boolean }> {
  const completedSet = new Set(habit.completedDates);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0, 12, 0, 0, 0).getDate();
  const cells: Array<{ dateKey: string; day: number; completed: boolean }> = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = toLocalDateKey(new Date(year, monthIndex0, day, 12, 0, 0, 0));
    cells.push({
      dateKey,
      day,
      completed: completedSet.has(dateKey),
    });
  }
  return cells;
}

function parseBedtimeMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  let total = h * 60 + m;
  // Normalize post-midnight bedtimes (e.g. 00:30 -> 24:30)
  if (h < 12) {
    total += 24 * 60;
  }
  return total;
}

export function getSleepConsistencyScore(
  state: PlannerState,
  anchorDateKey: string,
  days = 7
): number {
  const keys = getPastDateKeys(anchorDateKey, days);
  const sleeps = keys
    .map((k) => state.dailyLogs[k]?.sleep)
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  if (sleeps.length === 0) return 0;

  const goal = state.profile.sleepGoalHours;
  const targetBedMin = parseBedtimeMinutes(state.profile.targetBedtime);

  let totalNightScore = 0;
  for (const s of sleeps) {
    const hoursDiff = Math.abs(s.hours - goal);
    const hoursScore = Math.max(0, 1 - hoursDiff / 2.5);

    const bedDiff = Math.abs(parseBedtimeMinutes(s.bedtime) - targetBedMin);
    const bedScore = Math.max(0, 1 - bedDiff / 120);

    totalNightScore += hoursScore * 0.6 + bedScore * 0.4;
  }

  return Math.min(100, Math.max(0, Math.round((totalNightScore / sleeps.length) * 100)));
}

export function getStudyWeeklyHoursBySubject(
  state: PlannerState,
  anchorDateKey: string
): Array<{
  subject: StudySubject;
  minutes: number;
  hours: number;
  goalProgress: number;
}> {
  const weekKeys = new Set(
    getWeekDates(anchorDateKey, 1).map((d) => toLocalDateKey(d))
  );

  return state.studySubjects.map((subject) => {
    const minutes = state.studySessions
      .filter((s) => s.subjectId === subject.id && weekKeys.has(s.date))
      .reduce((acc, s) => acc + s.durationMin, 0);

    const hours = Math.round((minutes / 60) * 10) / 10;
    const goalMin = Math.max(1, subject.weeklyGoalHours * 60);
    const goalProgress = Math.min(100, Math.round((minutes / goalMin) * 100));

    return {
      subject,
      minutes,
      hours,
      goalProgress,
    };
  });
}

export function getTotalStudyHoursThisWeek(
  state: PlannerState,
  anchorDateKey: string
): number {
  const bySubject = getStudyWeeklyHoursBySubject(state, anchorDateKey);
  const totalMinutes = bySubject.reduce((acc, item) => acc + item.minutes, 0);
  return Math.round((totalMinutes / 60) * 10) / 10;
}

export function get2027GoalsProgress(state: PlannerState): {
  completed: number;
  total: number;
  percent: number;
} {
  const total = state.goals2027.length;
  const completed = state.goals2027.filter((g) => g.done).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percent };
}

export function getLifeWheelSummary(state: PlannerState): Array<{
  area: LifeAreaId;
  label: string;
  color: string;
  goals: Goal2027Item[];
  completedCount: number;
  percent: number;
}> {
  return LIFE_AREA_ORDER.map((area) => {
    const meta = LIFE_AREA_META[area];
    const goals = state.goals2027.filter((g) => g.lifeArea === area);
    const completedCount = goals.filter((g) => g.done).length;
    const percent =
      goals.length > 0
        ? Math.round(
            goals.reduce((acc, g) => acc + (g.done ? 100 : g.progress), 0) /
              goals.length
          )
        : 0;

    return {
      area,
      label: meta.label,
      color: meta.color,
      goals,
      completedCount,
      percent,
    };
  });
}

export function getEarnedMedals(
  state: PlannerState,
  anchorDateKey: string
): Array<MedalItem & { earned: boolean; progressPercent: number }> {
  const waterGoal = Math.max(1, state.profile.dailyWaterGoalMl);
  const past3 = getPastDateKeys(anchorDateKey, 3);
  const waterGoalDays = past3.filter(
    (k) => (state.dailyLogs[k]?.waterMl ?? 0) >= waterGoal
  ).length;

  const sugarStreak = getSugarFreeStreak(state, anchorDateKey);

  const maxHabitStreak = state.habits.reduce(
    (max, h) => Math.max(max, getHabitStreak(h, anchorDateKey)),
    0
  );

  const sleepScore = getSleepConsistencyScore(state, anchorDateKey, 7);
  const studyHours = getTotalStudyHoursThisWeek(state, anchorDateKey);

  const totalReadingPages = Object.values(state.dailyLogs).reduce(
    (sum, log) => sum + log.readingPages,
    0
  );

  const completedGoals = state.goals2027.filter((g) => g.done).length;

  const past7 = getPastDateKeys(anchorDateKey, 7);
  const steps7Days = past7.reduce(
    (sum, k) => sum + (state.dailyLogs[k]?.steps ?? 0),
    0
  );

  return state.medals.map((medal) => {
    let progressPercent = 0;
    let earned = false;

    switch (medal.ruleKey) {
      case 'water_goal_3d':
        progressPercent = Math.min(100, Math.round((waterGoalDays / 3) * 100));
        earned = waterGoalDays >= 3;
        break;
      case 'sugar_free_5d':
        progressPercent = Math.min(100, Math.round((sugarStreak / 5) * 100));
        earned = sugarStreak >= 5;
        break;
      case 'habit_streak_7d':
        progressPercent = Math.min(100, Math.round((maxHabitStreak / 7) * 100));
        earned = maxHabitStreak >= 7;
        break;
      case 'sleep_consistency_80':
        progressPercent = Math.min(100, Math.round((sleepScore / 80) * 100));
        earned = sleepScore >= 80;
        break;
      case 'study_5h_week':
        progressPercent = Math.min(100, Math.round((studyHours / 5) * 100));
        earned = studyHours >= 5;
        break;
      case 'reading_100p':
        progressPercent = Math.min(100, Math.round((totalReadingPages / 100) * 100));
        earned = totalReadingPages >= 100;
        break;
      case 'goal_2027_first':
        progressPercent = completedGoals >= 1 ? 100 : 0;
        earned = completedGoals >= 1;
        break;
      case 'steps_50k_week':
        progressPercent = Math.min(100, Math.round((steps7Days / 50000) * 100));
        earned = steps7Days >= 50000;
        break;
    }

    return {
      ...medal,
      earned,
      progressPercent,
    };
  });
}

export function getEventsForDate(
  state: PlannerState,
  dateKey: string
): CalendarEvent[] {
  const dayOfWeek = parseLocalDateKey(dateKey).getDay();

  return state.events
    .filter((evt) => {
      if (evt.date === dateKey) return true;
      if (evt.recurrence?.type === 'weekly') {
        return (
          dateKey >= evt.date && evt.recurrence.daysOfWeek.includes(dayOfWeek)
        );
      }
      return false;
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}
