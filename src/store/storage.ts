import type {
  DailyLog,
  PlannerExportPayload,
  PlannerState,
  SleepQuality,
  ThemeId,
} from '../types/planner';
import { createSeedState } from './seed';

export const STORAGE_KEY = 'just_dishs_things_2027_v1';

const VALID_THEMES: ThemeId[] = ['magenta-bloom', 'velvet-plum', 'rose-quartz'];
const VALID_SLEEP_QUALITIES: SleepQuality[] = ['poor', 'fair', 'good', 'great'];
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function isEntityArray(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every((item) => isPlainObject(item) && typeof item.id === 'string')
  );
}

function stripUnsafeKeys<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUnsafeKeys(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      clean[key] = stripUnsafeKeys(val);
    }
    return clean as T;
  }
  return value;
}

export function isValidThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && (VALID_THEMES as string[]).includes(v);
}

function isValidDailyLog(v: unknown): v is DailyLog {
  if (!isPlainObject(v)) return false;
  if (typeof v.date !== 'string' || !DATE_KEY_REGEX.test(v.date)) {
    return false;
  }
  if (
    !Array.isArray(v.top3) ||
    !v.top3.every((s) => typeof s === 'string')
  ) {
    return false;
  }
  if (
    !Array.isArray(v.todos) ||
    !v.todos.every(
      (t) =>
        isPlainObject(t) &&
        typeof t.id === 'string' &&
        typeof t.title === 'string' &&
        typeof t.done === 'boolean'
    )
  ) {
    return false;
  }
  if (typeof v.waterMl !== 'number' || !Number.isFinite(v.waterMl) || v.waterMl < 0) {
    return false;
  }
  if (
    !Array.isArray(v.waterUndoStack) ||
    !v.waterUndoStack.every(
      (n) => typeof n === 'number' && Number.isFinite(n) && n > 0
    )
  ) {
    return false;
  }
  if (!isEntityArray(v.meals)) return false;
  if (typeof v.sugarFreeDay !== 'boolean') return false;
  if (
    !Array.isArray(v.supplementsTakenIds) ||
    !v.supplementsTakenIds.every((id) => typeof id === 'string')
  ) {
    return false;
  }
  if (typeof v.steps !== 'number' || !Number.isFinite(v.steps) || v.steps < 0) {
    return false;
  }
  if (
    typeof v.readingPages !== 'number' ||
    !Number.isFinite(v.readingPages) ||
    v.readingPages < 0
  ) {
    return false;
  }
  if (typeof v.readingBook !== 'string') return false;
  if (v.sleep !== null && v.sleep !== undefined) {
    if (
      !isPlainObject(v.sleep) ||
      typeof v.sleep.hours !== 'number' ||
      !Number.isFinite(v.sleep.hours) ||
      v.sleep.hours < 0 ||
      typeof v.sleep.quality !== 'string' ||
      !(VALID_SLEEP_QUALITIES as string[]).includes(v.sleep.quality)
    ) {
      return false;
    }
  }
  if (
    !Array.isArray(v.windDownDoneIds) ||
    !v.windDownDoneIds.every((id) => typeof id === 'string')
  ) {
    return false;
  }
  return true;
}

export function isValidPlannerState(v: unknown): v is PlannerState {
  if (!isPlainObject(v)) return false;
  if (v.schemaVersion !== 1) return false;
  if (!isPlainObject(v.profile)) return false;

  const p = v.profile;
  if (
    typeof p.name !== 'string' ||
    !isValidThemeId(p.theme) ||
    typeof p.dailyWaterGoalMl !== 'number' ||
    !Number.isFinite(p.dailyWaterGoalMl) ||
    p.dailyWaterGoalMl <= 0 ||
    typeof p.dailyStepsGoal !== 'number' ||
    !Number.isFinite(p.dailyStepsGoal) ||
    p.dailyStepsGoal <= 0 ||
    typeof p.dailyReadingGoalPages !== 'number' ||
    !Number.isFinite(p.dailyReadingGoalPages) ||
    p.dailyReadingGoalPages <= 0 ||
    typeof p.sleepGoalHours !== 'number' ||
    !Number.isFinite(p.sleepGoalHours) ||
    p.sleepGoalHours <= 0 ||
    typeof p.targetBedtime !== 'string' ||
    typeof p.targetWakeTime !== 'string' ||
    typeof p.dreamYear !== 'number' ||
    !Number.isFinite(p.dreamYear) ||
    p.dreamYear <= 0 ||
    typeof p.visionStatement !== 'string'
  ) {
    return false;
  }

  if (!isPlainObject(v.dailyLogs)) return false;
  for (const [key, log] of Object.entries(v.dailyLogs)) {
    if (!DATE_KEY_REGEX.test(key)) return false;
    if (!isValidDailyLog(log)) return false;
    if (log.date !== key) return false;
  }

  if (
    !isEntityArray(v.supplements) ||
    !isEntityArray(v.windDownChecklist) ||
    !isEntityArray(v.events) ||
    !isEntityArray(v.habits) ||
    !isEntityArray(v.studySubjects) ||
    !isEntityArray(v.studySessions) ||
    !isEntityArray(v.goals2027) ||
    !isEntityArray(v.notes) ||
    !isEntityArray(v.medals)
  ) {
    return false;
  }

  if (
    typeof v.quoteIndex !== 'number' ||
    !Number.isFinite(v.quoteIndex) ||
    !Number.isInteger(v.quoteIndex) ||
    v.quoteIndex < 0
  ) {
    return false;
  }

  return true;
}

export function loadPlannerState(anchorDate: Date = new Date()): PlannerState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createSeedState(anchorDate);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedState(anchorDate);
    }
    const parsed: unknown = JSON.parse(raw);
    if (isValidPlannerState(parsed)) {
      return stripUnsafeKeys(parsed);
    }
  } catch {
    // Fall back to fresh seed on malformed JSON or restricted storage
  }
  return createSeedState(anchorDate);
}

export function savePlannerState(state: PlannerState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or restricted mode errors
  }
}

export function exportStateJson(state: PlannerState): string {
  const payload: PlannerExportPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    state,
  };
  return JSON.stringify(payload, null, 2);
}

export function importStateJson(
  rawJson: string
): { ok: true; state: PlannerState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON format.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Import payload must be a JSON object.' };
  }

  if (parsed.schemaVersion !== 1) {
    return {
      ok: false,
      error: 'Unsupported or missing schemaVersion (expected 1).',
    };
  }

  if (!isValidPlannerState(parsed.state)) {
    return {
      ok: false,
      error: 'Invalid Bloom Planner state structure or missing required fields.',
    };
  }

  return { ok: true, state: stripUnsafeKeys(parsed.state) };
}

export function resetToSeedState(anchorDate: Date = new Date()): PlannerState {
  const seed = createSeedState(anchorDate);
  savePlannerState(seed);
  return seed;
}
