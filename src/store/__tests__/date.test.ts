import { describe, expect, it } from 'vitest';
import {
  addDays,
  addDaysKey,
  formatDisplayDate,
  getDateStripKeys,
  getDaysUntil,
  getGreeting,
  getMonthGridDates,
  getPastDateKeys,
  getWeekDates,
  isSameDay,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../utils/date';

describe('date utilities (local timezone)', () => {
  it('formats local dates without UTC off-by-one shifts near midnight', () => {
    const earlyMorning = new Date(2026, 11, 16, 0, 15, 0);
    const lateNight = new Date(2026, 11, 16, 23, 55, 0);

    expect(toLocalDateKey(earlyMorning)).toBe('2026-12-16');
    expect(toLocalDateKey(lateNight)).toBe('2026-12-16');

    const parsed = parseLocalDateKey('2026-12-16');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(16);
    expect(toLocalDateKey(parsed)).toBe('2026-12-16');
  });

  it('rejects malformed or impossible date keys', () => {
    expect(() => parseLocalDateKey('2026-13-01')).toThrow();
    expect(() => parseLocalDateKey('2026-02-30')).toThrow();
    expect(() => parseLocalDateKey('not-a-date')).toThrow();
  });

  it('adds days accurately across month and year boundaries', () => {
    expect(addDaysKey('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysKey('2027-01-02', -3)).toBe('2026-12-30');
    expect(toLocalDateKey(addDays('2026-02-28', 1))).toBe('2026-03-01');
  });

  it('returns chronological past date keys and handles non-positive counts', () => {
    expect(getPastDateKeys('2026-12-16', 0)).toEqual([]);
    expect(getPastDateKeys('2026-12-16', -2)).toEqual([]);
    expect(getPastDateKeys('2026-12-16', 3)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ]);
    expect(getDateStripKeys('2026-12-16', 6, 7)).toHaveLength(14);
  });

  it('computes Monday-first week dates and complete month grids', () => {
    // 2026-12-16 is a Wednesday
    const week = getWeekDates('2026-12-16', 1);
    expect(week).toHaveLength(7);
    expect(toLocalDateKey(week[0])).toBe('2026-12-14'); // Monday
    expect(toLocalDateKey(week[6])).toBe('2026-12-20'); // Sunday

    const grid = getMonthGridDates(2026, 11, 1); // December 2026
    expect(grid.length % 7).toBe(0);
    expect([35, 42]).toContain(grid.length);
    expect(grid[0].getDay()).toBe(1); // Monday start
  });

  it('calculates day differences, same-day checks, formatting, and greetings', () => {
    expect(getDaysUntil('2026-12-25', '2026-12-16')).toBe(9);
    expect(getDaysUntil('2026-12-16', '2026-12-16')).toBe(0);
    expect(getDaysUntil('2026-12-10', '2026-12-16')).toBe(-6);

    expect(isSameDay(new Date(2026, 11, 16, 23, 50), '2026-12-16')).toBe(true);
    expect(formatDisplayDate('2026-12-16', { month: 'short', day: 'numeric' })).toContain('16');

    expect(getGreeting(new Date(2026, 11, 16, 9, 0))).toBe('Good morning');
    expect(getGreeting(new Date(2026, 11, 16, 14, 0))).toBe('Good afternoon');
    expect(getGreeting(new Date(2026, 11, 16, 20, 0))).toBe('Good evening');
  });
});
