import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDailyLog, createSeedState } from '../seed';
import {
  exportStateJson,
  importStateJson,
  loadPlannerState,
  resetToSeedState,
  savePlannerState,
  STORAGE_KEY,
} from '../storage';

describe('storage persistence & JSON portability', () => {
  const anchor = new Date(2026, 11, 16, 10, 0, 0);

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('falls back to fresh seed when storage is empty or corrupted', () => {
    const fresh = loadPlannerState(anchor);
    expect(fresh.schemaVersion).toBe(1);
    expect(fresh.profile.name).toBe('Dish');

    window.localStorage.setItem(STORAGE_KEY, '{not valid json');
    expect(loadPlannerState(anchor).profile.name).toBe('Dish');

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 99, profile: {} })
    );
    expect(loadPlannerState(anchor).schemaVersion).toBe(1);
  });

  it('saves and reloads PlannerState roundtrip under STORAGE_KEY', () => {
    const seed = createSeedState(anchor);
    seed.profile.name = 'Bloom Tester';
    seed.profile.theme = 'velvet-plum';
    savePlannerState(seed);

    const loaded = loadPlannerState(anchor);
    expect(loaded.profile.name).toBe('Bloom Tester');
    expect(loaded.profile.theme).toBe('velvet-plum');
  });

  it('exports valid JSON and strictly validates imports', () => {
    const seed = createSeedState(anchor);
    seed.profile.theme = 'rose-quartz';
    const json = exportStateJson(seed);

    const parsed = JSON.parse(json) as { schemaVersion: number; exportedAt: string };
    expect(parsed.schemaVersion).toBe(1);
    expect(typeof parsed.exportedAt).toBe('string');

    const ok = importStateJson(json);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.state.profile.theme).toBe('rose-quartz');
    }

    expect(importStateJson('{bad').ok).toBe(false);
    expect(importStateJson(JSON.stringify({ schemaVersion: 2, state: seed })).ok).toBe(
      false
    );

    const badThemeState = {
      ...seed,
      profile: { ...seed.profile, theme: 'invalid-theme' },
    };
    expect(
      importStateJson(
        JSON.stringify({ schemaVersion: 1, exportedAt: '', state: badThemeState })
      ).ok
    ).toBe(false);

    const missingHabits = { ...seed, habits: null };
    expect(
      importStateJson(
        JSON.stringify({ schemaVersion: 1, exportedAt: '', state: missingHabits })
      ).ok
    ).toBe(false);
  });

  it('rejects adversarial malformed dailyLogs, negative/non-finite metrics, invalid keys, and bad collection elements', () => {
    const seed = createSeedState(anchor);
    const todayKey = '2026-12-16';
    seed.dailyLogs[todayKey] = createEmptyDailyLog(todayKey);
    const wrap = (stateObj: unknown) =>
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-12-16T10:00:00.000Z',
        state: stateObj,
      });

    // Negative waterMl
    const negWater = structuredClone(seed);
    negWater.dailyLogs[todayKey].waterMl = -250;
    expect(importStateJson(wrap(negWater)).ok).toBe(false);

    // Infinity waterMl (JSON 1e309 parses to Infinity)
    const infJson = wrap(seed).replace(
      `"waterMl":${seed.dailyLogs[todayKey].waterMl}`,
      `"waterMl":1e309`
    );
    expect(infJson).toContain('"waterMl":1e309');
    expect(importStateJson(infJson).ok).toBe(false);

    // Invalid waterUndoStack entries (0 or negative)
    const badUndo = structuredClone(seed);
    badUndo.dailyLogs[todayKey].waterUndoStack = [250, 0];
    expect(importStateJson(wrap(badUndo)).ok).toBe(false);

    // Negative steps
    const negSteps = structuredClone(seed);
    negSteps.dailyLogs[todayKey].steps = -100;
    expect(importStateJson(wrap(negSteps)).ok).toBe(false);

    // Negative readingPages
    const negReading = structuredClone(seed);
    negReading.dailyLogs[todayKey].readingPages = -5;
    expect(importStateJson(wrap(negReading)).ok).toBe(false);

    // Missing top3
    const missingTop3 = structuredClone(seed) as unknown as Record<string, unknown>;
    const logsNoTop3 = structuredClone(seed.dailyLogs) as unknown as Record<
      string,
      Record<string, unknown>
    >;
    delete logsNoTop3[todayKey].top3;
    missingTop3.dailyLogs = logsNoTop3;
    expect(importStateJson(wrap(missingTop3)).ok).toBe(false);

    // Invalid sleep log
    const badSleep = structuredClone(seed);
    badSleep.dailyLogs[todayKey].sleep = {
      hours: -2,
      quality: 'good',
      bedtime: '23:00',
      wakeTime: '06:30',
    };
    expect(importStateJson(wrap(badSleep)).ok).toBe(false);

    // Non-date dailyLogs key
    const nonDateKey = structuredClone(seed);
    nonDateKey.dailyLogs['not-a-date'] = structuredClone(seed.dailyLogs[todayKey]);
    expect(importStateJson(wrap(nonDateKey)).ok).toBe(false);

    // Mismatched dailyLogs key vs log.date
    const mismatchedKey = structuredClone(seed);
    mismatchedKey.dailyLogs[todayKey] = {
      ...structuredClone(seed.dailyLogs[todayKey]),
      date: '2026-12-15',
    };
    expect(importStateJson(wrap(mismatchedKey)).ok).toBe(false);

    // Negative / zero profile goals
    const negGoal = structuredClone(seed);
    negGoal.profile.dailyWaterGoalMl = -500;
    expect(importStateJson(wrap(negGoal)).ok).toBe(false);

    const zeroStepsGoal = structuredClone(seed);
    zeroStepsGoal.profile.dailyStepsGoal = 0;
    expect(importStateJson(wrap(zeroStepsGoal)).ok).toBe(false);

    // Null or primitive collection elements
    const nullHabit = structuredClone(seed) as unknown as Record<string, unknown>;
    nullHabit.habits = [null];
    expect(importStateJson(wrap(nullHabit)).ok).toBe(false);

    const primitiveGoal = structuredClone(seed) as unknown as Record<string, unknown>;
    primitiveGoal.goals2027 = ['not-an-object'];
    expect(importStateJson(wrap(primitiveGoal)).ok).toBe(false);

    // Negative quoteIndex
    const negQuote = structuredClone(seed);
    negQuote.quoteIndex = -1;
    expect(importStateJson(wrap(negQuote)).ok).toBe(false);

    // __proto__ inside dailyLogs must be rejected
    const protoDailyLogsJson = `{"schemaVersion":1,"exportedAt":"","state":${JSON.stringify({
      ...seed,
      dailyLogs: {},
    }).replace(
      '"dailyLogs":{}',
      `"dailyLogs":{"__proto__":${JSON.stringify(seed.dailyLogs[todayKey])}}`
    )}}`;
    expect(importStateJson(protoDailyLogsJson).ok).toBe(false);

    // Extra __proto__ property at root/state is stripped cleanly without polluting Object.prototype
    const extraProtoJson = `{"schemaVersion":1,"__proto__":{"polluted":true},"exportedAt":"","state":${JSON.stringify(
      seed
    ).replace('{', '{"__proto__":{"polluted":true},')}}`;
    const cleanRes = importStateJson(extraProtoJson);
    expect(cleanRes.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (cleanRes.ok) {
      expect(Object.prototype.hasOwnProperty.call(cleanRes.state, '__proto__')).toBe(
        false
      );
    }
  });

  it('resets localStorage back to a clean seed', () => {
    const seed = createSeedState(anchor);
    seed.profile.name = 'Modified';
    savePlannerState(seed);

    const reset = resetToSeedState(anchor);
    expect(reset.profile.name).toBe('Dish');
    expect(loadPlannerState(anchor).profile.name).toBe('Dish');
  });
});
