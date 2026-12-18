import { describe, expect, it } from 'vitest';
import { createSeedState } from '../seed';
import type { LifeAreaId } from '../../types/planner';
import { getDaysUntil } from '../../utils/date';

describe('createSeedState', () => {
  const anchor = new Date(2026, 11, 16, 10, 0, 0);
  const seed = createSeedState(anchor);

  it('anchors dailyLogs to today plus 14 prior days (15 total keys)', () => {
    const keys = Object.keys(seed.dailyLogs).sort();
    expect(keys).toHaveLength(15);
    expect(keys[0]).toBe('2026-12-02');
    expect(keys[keys.length - 1]).toBe('2026-12-16');
  });

  it('matches waterUndoStack sums to waterMl for all seeded days', () => {
    for (const log of Object.values(seed.dailyLogs)) {
      const sum = log.waterUndoStack.reduce((acc, v) => acc + v, 0);
      expect(sum).toBe(log.waterMl);
    }
  });

  it('covers all 7 life areas and 10 Top-10 2027 goals with valid habit links', () => {
    const areas: LifeAreaId[] = [
      'body',
      'mind',
      'money',
      'love',
      'family',
      'work',
      'growth',
    ];
    const covered = new Set(seed.goals2027.map((g) => g.lifeArea));
    for (const area of areas) {
      expect(covered.has(area)).toBe(true);
    }

    const top10 = seed.goals2027.filter((g) => g.isTop10);
    expect(top10).toHaveLength(10);

    const habitIds = new Set(seed.habits.map((h) => h.id));
    for (const goal of seed.goals2027) {
      for (const hid of goal.linkedHabitIds) {
        expect(habitIds.has(hid)).toBe(true);
      }
    }
  });

  it('seeds future exam dates relative to the anchor date', () => {
    for (const subj of seed.studySubjects) {
      expect(subj.examDate).not.toBeNull();
      if (subj.examDate) {
        expect(getDaysUntil(subj.examDate, anchor)).toBeGreaterThan(0);
      }
    }
  });
});
