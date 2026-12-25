import type { DailyCaption, DailyCaptionsMap } from './captions/types';
import { CAPTIONS_2026_12 } from './captions/2026-12';
import { CAPTIONS_2027_01 } from './captions/2027-01';
import { CAPTIONS_2027_02 } from './captions/2027-02';
import { CAPTIONS_2027_03 } from './captions/2027-03';
import { CAPTIONS_2027_04 } from './captions/2027-04';
import { CAPTIONS_2027_05 } from './captions/2027-05';
import { CAPTIONS_2027_06 } from './captions/2027-06';
import { CAPTIONS_2027_07 } from './captions/2027-07';
import { CAPTIONS_2027_08 } from './captions/2027-08';
import { CAPTIONS_2027_09 } from './captions/2027-09';
import { CAPTIONS_2027_10 } from './captions/2027-10';
import { CAPTIONS_2027_11 } from './captions/2027-11';
import { CAPTIONS_2027_12 } from './captions/2027-12';

export type { DailyCaption, DailyCaptionsMap } from './captions/types';

export const DAILY_CAPTION_START = '2026-12-25';
export const DAILY_CAPTION_END = '2027-12-31';

export const FALLBACK_DAILY_CAPTION: DailyCaption = {
  genie: "Heyy Disshh, your favourite genie is always right here with stardust and wishes for you.",
  quote: "Every quiet habit you honour today gently shapes a brighter tomorrow.",
};

export const DAILY_CAPTIONS: DailyCaptionsMap = {
  ...CAPTIONS_2026_12,
  ...CAPTIONS_2027_01,
  ...CAPTIONS_2027_02,
  ...CAPTIONS_2027_03,
  ...CAPTIONS_2027_04,
  ...CAPTIONS_2027_05,
  ...CAPTIONS_2027_06,
  ...CAPTIONS_2027_07,
  ...CAPTIONS_2027_08,
  ...CAPTIONS_2027_09,
  ...CAPTIONS_2027_10,
  ...CAPTIONS_2027_11,
  ...CAPTIONS_2027_12,
};

export const ALL_CAPTION_DATES = Object.keys(DAILY_CAPTIONS).sort();

/**
 * Converts a Date to YYYY-MM-DD using the device's LOCAL calendar date (never UTC).
 */
export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface ResolvedDailyCaption extends DailyCaption {
  dateKey: string;
  isFallback: boolean;
}

/**
 * Returns the daily caption for the given local date (or YYYY-MM-DD string).
 * Falls back cleanly outside 2026-12-25 .. 2027-12-31.
 */
export function getDailyCaption(dateOrKey: Date | string = new Date()): ResolvedDailyCaption {
  const dateKey =
    typeof dateOrKey === 'string' ? dateOrKey : toLocalDateKey(dateOrKey);
  const entry = DAILY_CAPTIONS[dateKey];
  if (entry) {
    return { ...entry, dateKey, isFallback: false };
  }
  return { ...FALLBACK_DAILY_CAPTION, dateKey, isFallback: true };
}

export interface PastQuoteItem {
  dateKey: string;
  quote: string;
}

/**
 * Returns quotes from earlier days (strictly < todayKey, ordered newest-first)
 * so "Past quotes" never exposes future dates.
 */
export function getPastDailyQuotes(dateOrKey: Date | string = new Date()): PastQuoteItem[] {
  const todayKey =
    typeof dateOrKey === 'string' ? dateOrKey : toLocalDateKey(dateOrKey);
  return ALL_CAPTION_DATES.filter((key) => key < todayKey)
    .reverse()
    .map((dateKey) => ({
      dateKey,
      quote: DAILY_CAPTIONS[dateKey].quote,
    }));
}
