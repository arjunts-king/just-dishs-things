import { describe, expect, it } from 'vitest';
import { createEmptyDailyLog, createSeedState } from '../seed';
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
  const todayKey = '2026-12-16';

  it('returns 0% completion, 0 hydration, and 0 sleep consistency when nothing is logged', () => {
    const emptyState = createSeedState(new Date(2026, 11, 16, 10, 0, 0));
    expect(getTodayCompletionPercent(emptyState, todayKey)).toBe(0);
    expect(getHydrationPercent(emptyState, todayKey)).toBe(0);
    expect(getSleepConsistencyScore(emptyState, todayKey, 7)).toBe(0);
    expect(getSugarFreeStreak(emptyState, todayKey)).toBe(0);
  });

  it('computes hydration and daily completion percentages clamped to 0..100', () => {
    const state = createSeedState();
    state.dailyLogs[todayKey] = {
      ...createEmptyDailyLog(todayKey),
      waterMl: 1250,
      todos: [
        {
          id: 't1',
          title: 'Plan 2027',
          done: false,
          scheduledHour: 9,
          durationMin: 30,
          priority: 'high',
          createdAt: '2026-12-16T08:00:00Z',
        },
      ],
    };

    expect(getHydrationPercent(state, todayKey)).toBe(63); // 1250 / 2000

    const baseline = getTodayCompletionPercent(state, todayKey);
    expect(baseline).toBeGreaterThan(0);
    expect(baseline).toBeLessThan(100);

    state.dailyLogs[todayKey].waterMl = 5000;
    expect(getHydrationPercent(state, todayKey)).toBe(100);
    state.dailyLogs[todayKey].todos[0].done = true;
    expect(getTodayCompletionPercent(state, todayKey)).toBeGreaterThan(baseline);
    expect(getTodayCompletionPercent(state, todayKey)).toBeLessThanOrEqual(100);
  });

  it('counts sugar-free streak and stops on a false day', () => {
    const state = createSeedState();
    for (let offset = -3; offset <= 0; offset += 1) {
      const k = addDaysKey(todayKey, offset);
      state.dailyLogs[k] = { ...createEmptyDailyLog(k), sugarFreeDay: true };
    }
    expect(getSugarFreeStreak(state, todayKey)).toBe(4);

    state.dailyLogs[addDaysKey(todayKey, -2)].sugarFreeDay = false;
    expect(getSugarFreeStreak(state, todayKey)).toBe(2);
  });

  it('computes habit streak, habit of the week, and monthly heatmap', () => {
    const state = createSeedState();
    state.habits = [
      {
        id: 'hab-1',
        title: 'Hydrate',
        icon: '💧',
        color: '#FF7AB8',
        targetDaysPerWeek: 7,
        completedDates: [todayKey, addDaysKey(todayKey, -1), addDaysKey(todayKey, -2)],
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'hab-2',
        title: 'Read',
        icon: '📖',
        color: '#C4B5FD',
        targetDaysPerWeek: 5,
        completedDates: [todayKey],
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];

    expect(getHabitStreak(state.habits[0], todayKey)).toBe(3);

    const best = getHabitOfTheWeek(state, todayKey);
    expect(best).not.toBeNull();
    expect(best?.habit.id).toBe('hab-1');

    const heatmap = getMonthlyHabitHeatmap(state.habits[0], 2026, 11);
    expect(heatmap).toHaveLength(31);
    expect(heatmap.find((c) => c.dateKey === todayKey)?.completed).toBe(true);
  });

  it('computes sleep consistency, weekly study hours, goals progress, life wheel, and medals', () => {
    const state = createSeedState();
    state.dailyLogs[todayKey] = {
      ...createEmptyDailyLog(todayKey),
      sleep: { hours: 8, quality: 'great', bedtime: '23:00', wakeTime: '07:00' },
    };
    state.studySubjects = [
      { id: 's1', name: 'Math', color: '#FF7AB8', weeklyGoalHours: 5, examDate: '2027-02-01', notes: '', flashcards: [] },
    ];
    state.studySessions = [
      { id: 'ss1', subjectId: 's1', date: todayKey, durationMin: 60, mode: 'pomodoro', completedAt: '2026-12-16T10:00:00Z' },
    ];
    state.goals2027 = [
      { id: 'g1', title: 'Run 5k', lifeArea: 'body', isTop10: true, done: true, progress: 100, linkedHabitIds: [], targetQuarter: 'Q1' },
      { id: 'g2', title: 'Save $5k', lifeArea: 'money', isTop10: true, done: false, progress: 20, linkedHabitIds: [], targetQuarter: 'Q2' },
    ];

    const sleepScore = getSleepConsistencyScore(state, todayKey, 7);
    expect(sleepScore).toBeGreaterThan(0);
    expect(sleepScore).toBeLessThanOrEqual(100);

    const bySubj = getStudyWeeklyHoursBySubject(state, todayKey);
    expect(bySubj).toHaveLength(1);
    expect(getTotalStudyHoursThisWeek(state, todayKey)).toBe(1);

    const goalsProgress = get2027GoalsProgress(state);
    expect(goalsProgress.total).toBe(2);
    expect(goalsProgress.completed).toBe(1);
    expect(goalsProgress.percent).toBe(50);

    const wheel = getLifeWheelSummary(state);
    expect(wheel).toHaveLength(7);

    const medals = getEarnedMedals(state, todayKey);
    expect(medals).toHaveLength(8);
    expect(medals.some((m) => m.earned)).toBe(true);
  });

  it('resolves both single and weekly recurring events for a given date', () => {
    const state = createSeedState();
    state.events = [
      {
        id: 'e1',
        title: 'Pilates Flow',
        date: '2026-12-14',
        startTime: '08:00',
        durationMin: 60,
        category: 'health',
        color: '#FF7AB8',
        recurrence: { type: 'weekly', daysOfWeek: [1, 3] },
      },
      {
        id: 'e2',
        title: 'Product Design Sync',
        date: '2026-12-16',
        startTime: '14:00',
        durationMin: 45,
        category: 'work',
        color: '#67E8F9',
      },
    ];

    const wedEvents = getEventsForDate(state, '2026-12-16');
    expect(wedEvents.map((e) => e.title)).toContain('Pilates Flow');
    expect(wedEvents.map((e) => e.title)).toContain('Product Design Sync');
  });
});
