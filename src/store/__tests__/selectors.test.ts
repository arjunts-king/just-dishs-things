import { describe, expect, it } from 'vitest';
import { createSeedState } from '../seed';
import {
  get2027GoalsProgress,
  getEarnedMedals,
  getEventsForDate,
  getHabitOfTheWeek,
  getHabitStreak,
  getHydrationPercent,
  getLifeWheelSummary,
  getMonthlyHabitHeatmap,
  getSleepConsistencyScore,
  getStudyWeeklyHoursBySubject,
  getSugarFreeStreak,
  getTodayCompletionPercent,
  getTotalStudyHoursThisWeek,
} from '../selectors';
import { addDaysKey } from '../../utils/date';

describe('planner selectors', () => {
  const anchor = new Date(2026, 11, 16, 10, 0, 0); // Wednesday Dec 16, 2026
  const todayKey = '2026-12-16';

  it('computes hydration and daily completion percentages clamped to 0..100', () => {
    const state = createSeedState(anchor);
    expect(getHydrationPercent(state, todayKey)).toBe(63); // 1250 / 2000

    const baseline = getTodayCompletionPercent(state, todayKey);
    expect(baseline).toBeGreaterThan(0);
    expect(baseline).toBeLessThan(100);

    state.dailyLogs[todayKey].waterMl = 5000;
    expect(getHydrationPercent(state, todayKey)).toBe(100);
    for (const todo of state.dailyLogs[todayKey].todos) {
      todo.done = true;
    }
    expect(getTodayCompletionPercent(state, todayKey)).toBeGreaterThan(baseline);
    expect(getTodayCompletionPercent(state, todayKey)).toBeLessThanOrEqual(100);
  });

  it('counts sugar-free streak and stops on a false day', () => {
    const state = createSeedState(anchor);
    expect(getSugarFreeStreak(state, todayKey)).toBe(7);

    state.dailyLogs[addDaysKey(todayKey, -2)].sugarFreeDay = false;
    expect(getSugarFreeStreak(state, todayKey)).toBe(2);
  });

  it('computes habit streak, habit of the week, and monthly heatmap', () => {
    const state = createSeedState(anchor);
    const hydrationHabit = state.habits[0];
    expect(getHabitStreak(hydrationHabit, todayKey)).toBe(10);

    const best = getHabitOfTheWeek(state, todayKey);
    expect(best).not.toBeNull();
    // hab-nosugar has 7 completions against a 6/wk target (7/6 > 7/7)
    expect(best?.habit.id).toBe('hab-nosugar');

    // When rates tie at 1.0, higher streak wins the tie-breaker
    state.habits[3].completedDates = state.habits[3].completedDates.slice(0, 6);
    const tiedBest = getHabitOfTheWeek(state, todayKey);
    expect(tiedBest?.habit.id).toBe('hab-hydration');

    const heatmap = getMonthlyHabitHeatmap(hydrationHabit, 2026, 11);
    expect(heatmap).toHaveLength(31);
    expect(heatmap.find((c) => c.dateKey === todayKey)?.completed).toBe(true);
  });

  it('computes sleep consistency, weekly study hours, goals progress, life wheel, and medals', () => {
    const state = createSeedState(anchor);

    const sleepScore = getSleepConsistencyScore(state, todayKey, 7);
    expect(sleepScore).toBeGreaterThan(0);
    expect(sleepScore).toBeLessThanOrEqual(100);

    const bySubj = getStudyWeeklyHoursBySubject(state, todayKey);
    expect(bySubj).toHaveLength(4);
    expect(getTotalStudyHoursThisWeek(state, todayKey)).toBeGreaterThan(0);

    const goalsProgress = get2027GoalsProgress(state);
    expect(goalsProgress.total).toBe(12);
    expect(goalsProgress.completed).toBe(2);
    expect(goalsProgress.percent).toBe(17);

    const wheel = getLifeWheelSummary(state);
    expect(wheel).toHaveLength(7);

    const medals = getEarnedMedals(state, todayKey);
    expect(medals).toHaveLength(8);
    expect(medals.some((m) => m.earned)).toBe(true);
  });

  it('resolves both single and weekly recurring events for a given date', () => {
    const state = createSeedState(anchor);
    // 2026-12-16 is Wednesday (getDay() === 3): Pilates Flow recurs [1, 3] + Product Design Sync
    const wedEvents = getEventsForDate(state, '2026-12-16');
    expect(wedEvents.map((e) => e.title)).toContain('Pilates Flow');
    expect(wedEvents.map((e) => e.title)).toContain('Product Design Sync');

    // 2026-12-17 is Thursday (getDay() === 4): Deep Study Sprint [2, 4] + Dentist Appointment (+1)
    const thuEvents = getEventsForDate(state, '2026-12-17');
    expect(thuEvents.map((e) => e.title)).toContain('Deep Study Sprint');
    expect(thuEvents.map((e) => e.title)).toContain('Dentist Appointment');
  });
});
