import { describe, expect, it } from 'vitest';
import { createEmptyDailyLog, createSeedState } from '../seed';

describe('createSeedState', () => {
  const anchor = new Date(2026, 11, 16, 10, 0, 0);

  it('starts with a clean blank state and default profile targets', () => {
    const state = createSeedState(anchor);
    expect(state.schemaVersion).toBe(1);
    expect(state.profile.name).toBe('Dish');
    expect(state.profile.dreamYear).toBe(2027);
    expect(Object.keys(state.dailyLogs)).toHaveLength(0);
    expect(state.supplements).toHaveLength(0);
    expect(state.windDownChecklist).toHaveLength(0);
    expect(state.events).toHaveLength(0);
    expect(state.habits).toHaveLength(0);
    expect(state.studySubjects).toHaveLength(0);
    expect(state.studySessions).toHaveLength(0);
    expect(state.goals2027).toHaveLength(0);
    expect(state.notes).toHaveLength(0);
    expect(state.medals).toHaveLength(8);
  });

  it('creates empty daily logs with zeroed metrics and null sleep', () => {
    const log = createEmptyDailyLog('2026-12-16');
    expect(log.date).toBe('2026-12-16');
    expect(log.waterMl).toBe(0);
    expect(log.steps).toBe(0);
    expect(log.readingPages).toBe(0);
    expect(log.sleep).toBeNull();
    expect(log.todos).toHaveLength(0);
    expect(log.meals).toHaveLength(0);
  });
});
