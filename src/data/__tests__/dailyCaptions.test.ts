import { describe, expect, it } from 'vitest';
import {
  ALL_CAPTION_DATES,
  DAILY_CAPTIONS,
  DAILY_CAPTION_END,
  DAILY_CAPTION_START,
  FALLBACK_DAILY_CAPTION,
  getDailyCaption,
  getPastDailyQuotes,
  toLocalDateKey,
} from '../dailyCaptions';

function enumerateExpectedDates(startKey: string, endKey: string): string[] {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const result: string[] = [];
  while (cursor <= end) {
    result.push(toLocalDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function jaccardSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

describe('DAILY_CAPTIONS dataset (2026-12-25 .. 2027-12-31)', () => {
  const expectedDates = enumerateExpectedDates(DAILY_CAPTION_START, DAILY_CAPTION_END);

  it('contains all 372 consecutive dates with none missing or extra', () => {
    expect(expectedDates).toHaveLength(372);
    expect(ALL_CAPTION_DATES).toHaveLength(372);
    expect(ALL_CAPTION_DATES).toEqual(expectedDates);
  });

  it('meets length limits, Disshh greeting rule, and has no placeholders', () => {
    for (const dateKey of expectedDates) {
      const entry = DAILY_CAPTIONS[dateKey];
      expect(entry, `Missing entry for ${dateKey}`).toBeDefined();
      expect(entry.genie.length, `${dateKey} genie too long`).toBeLessThanOrEqual(120);
      expect(entry.quote.length, `${dateKey} quote too long`).toBeLessThanOrEqual(140);
      expect(entry.genie, `${dateKey} genie must start by greeting Disshh`).toMatch(
        /^(Heyy\s+)?Disshh\b/
      );
      expect(entry.genie).not.toMatch(/\.\.\.|\[|\]|\{|\}/);
      expect(entry.quote).not.toMatch(/\.\.\.|\[|\]|\{|\}/);
    }
  });

  it('has 744 completely unique lines across genie and quote combined', () => {
    const seen = new Map<string, string>();
    for (const dateKey of expectedDates) {
      const { genie, quote } = DAILY_CAPTIONS[dateKey];
      const normG = genie.trim().toLowerCase();
      const normQ = quote.trim().toLowerCase();
      expect(seen.has(normG), `Duplicate genie at ${dateKey} (already in ${seen.get(normG)})`).toBe(false);
      seen.set(normG, `${dateKey}:genie`);
      expect(seen.has(normQ), `Duplicate quote at ${dateKey} (already in ${seen.get(normQ)})`).toBe(false);
      seen.set(normQ, `${dateKey}:quote`);
    }
    expect(seen.size).toBe(744);
  });

  it('uses no opening three words more than 3 times in quotes, and varies genie lines after Heyy Disshh', () => {
    const quotePrefixes = new Map<string, string[]>();
    const genieAfterPrefixes = new Map<string, string[]>();

    for (const dateKey of expectedDates) {
      const { genie, quote } = DAILY_CAPTIONS[dateKey];
      const qWords = normalizeWords(quote);
      const qPrefix = qWords.slice(0, 3).join(' ');
      quotePrefixes.set(qPrefix, [...(quotePrefixes.get(qPrefix) ?? []), dateKey]);

      const afterDisshh = genie.replace(/^(Heyy\s+)?Disshh[,!\s]+/i, '');
      const gWords = normalizeWords(afterDisshh);
      const gPrefix = gWords.slice(0, 3).join(' ');
      genieAfterPrefixes.set(gPrefix, [...(genieAfterPrefixes.get(gPrefix) ?? []), dateKey]);
    }

    const overusedQuotePrefixes = [...quotePrefixes.entries()].filter(([, list]) => list.length > 3);
    expect(overusedQuotePrefixes, `Overused quote 3-word openings: ${JSON.stringify(overusedQuotePrefixes)}`).toEqual([]);

    const overusedGeniePrefixes = [...genieAfterPrefixes.entries()].filter(([, list]) => list.length > 3);
    expect(overusedGeniePrefixes, `Overused genie openings after Heyy Disshh: ${JSON.stringify(overusedGeniePrefixes)}`).toEqual([]);
  });

  it('has no near-duplicate pairs (high Jaccard word similarity)', () => {
    const genieWordLists = expectedDates.map((d) => ({
      dateKey: d,
      words: normalizeWords(DAILY_CAPTIONS[d].genie.replace(/^(Heyy\s+)?Disshh[,!\s]+/i, '')),
    }));
    const quoteWordLists = expectedDates.map((d) => ({
      dateKey: d,
      words: normalizeWords(DAILY_CAPTIONS[d].quote),
    }));

    const nearDupes: Array<{ kind: string; a: string; b: string; score: number }> = [];
    const THRESHOLD = 0.65;

    for (let i = 0; i < expectedDates.length; i += 1) {
      for (let j = i + 1; j < expectedDates.length; j += 1) {
        const gScore = jaccardSimilarity(genieWordLists[i].words, genieWordLists[j].words);
        if (gScore >= THRESHOLD) {
          nearDupes.push({
            kind: 'genie',
            a: `${genieWordLists[i].dateKey}: ${DAILY_CAPTIONS[genieWordLists[i].dateKey].genie}`,
            b: `${genieWordLists[j].dateKey}: ${DAILY_CAPTIONS[genieWordLists[j].dateKey].genie}`,
            score: Number(gScore.toFixed(2)),
          });
        }
        const qScore = jaccardSimilarity(quoteWordLists[i].words, quoteWordLists[j].words);
        if (qScore >= THRESHOLD) {
          nearDupes.push({
            kind: 'quote',
            a: `${quoteWordLists[i].dateKey}: ${DAILY_CAPTIONS[quoteWordLists[i].dateKey].quote}`,
            b: `${quoteWordLists[j].dateKey}: ${DAILY_CAPTIONS[quoteWordLists[j].dateKey].quote}`,
            score: Number(qScore.toFixed(2)),
          });
        }
      }
    }

    expect(nearDupes, `Near-duplicate captions found: ${JSON.stringify(nearDupes, null, 2)}`).toEqual([]);
  });

  it('picks captions by device local date, returns fallbacks outside range, and only returns earlier days for Past quotes', () => {
    // Local midnight / late night test using Date(year, monthIndex, day, hour, minute)
    const lateNight = new Date(2027, 0, 15, 23, 55, 0);
    const caption = getDailyCaption(lateNight);
    expect(caption.dateKey).toBe('2027-01-15');
    expect(caption.isFallback).toBe(false);
    expect(caption.genie).toContain('Pongal');

    // Before start date -> fallback
    const beforeStart = getDailyCaption(new Date(2026, 11, 24, 12, 0, 0));
    expect(beforeStart.isFallback).toBe(true);
    expect(beforeStart.genie).toBe(FALLBACK_DAILY_CAPTION.genie);
    expect(beforeStart.quote).toBe(FALLBACK_DAILY_CAPTION.quote);

    // After end date -> fallback
    const afterEnd = getDailyCaption(new Date(2028, 0, 1, 9, 0, 0));
    expect(afterEnd.isFallback).toBe(true);
    expect(afterEnd.genie).toBe(FALLBACK_DAILY_CAPTION.genie);

    // Past quotes only include strictly earlier dates, never today or future
    const pastForDec27 = getPastDailyQuotes('2026-12-27');
    expect(pastForDec27.map((p) => p.dateKey)).toEqual(['2026-12-26', '2026-12-25']);
    expect(getPastDailyQuotes('2026-12-25')).toEqual([]);
  });
});
