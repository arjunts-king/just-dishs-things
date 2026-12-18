import type { CalendarEvent, EventCategory } from '../types/planner';
import { getWeekDates, parseLocalDateKey, toLocalDateKey } from './date';

export const EVENT_CATEGORY_META: Record<
  EventCategory,
  { label: string; color: string }
> = {
  health: { label: 'Health', color: '#FF7AB8' },
  study: { label: 'Study', color: '#C4B5FD' },
  work: { label: 'Work', color: '#67E8F9' },
  personal: { label: 'Personal', color: '#86EFAC' },
  social: { label: 'Social', color: '#FDBA74' },
};

const WEEKDAY_TOKEN_MAP: Array<{ pattern: RegExp; day: number }> = [
  { pattern: /\b(?:sun|sunday)\b/gi, day: 0 },
  { pattern: /\b(?:mon|monday)\b/gi, day: 1 },
  { pattern: /\b(?:tue|tues|tuesday)\b/gi, day: 2 },
  { pattern: /\b(?:wed|wednesday)\b/gi, day: 3 },
  { pattern: /\b(?:thu|thur|thurs|thursday)\b/gi, day: 4 },
  { pattern: /\b(?:fri|friday)\b/gi, day: 5 },
  { pattern: /\b(?:sat|saturday)\b/gi, day: 6 },
];

const STUDY_RE =
  /\b(study|exam|class|lecture|algebra|math|biology|chemistry|physics|flashcards?|homework|reading|course|tutor|spanish|review|quiz|lab|essay|thesis|research)\b/i;
const HEALTH_RE =
  /\b(dentist|dental|doctor|pilates|barre|yoga|gym|cardio|workout|run|running|walk|swim|stretch|therapy|checkup|clinic|massage|meditation|fitness|spin)\b/i;
const WORK_RE =
  /\b(standup|sync|meeting|call|project|sprint|client|deep\s*work|work|interview|presentation|demo|1:1|design|office|deadline)\b/i;
const SOCIAL_RE =
  /\b(coffee|dinner|lunch|brunch|party|birthday|maya|date|drinks|hangout|movie|concert|friends?|family)\b/i;

export function inferEventCategory(text: string): EventCategory {
  if (STUDY_RE.test(text)) return 'study';
  if (HEALTH_RE.test(text)) return 'health';
  if (WORK_RE.test(text)) return 'work';
  if (SOCIAL_RE.test(text)) return 'social';
  return 'personal';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function extractTime(input: string): { startTime: string; stripped: string } {
  // Match 12h (e.g. "4pm", "4:30 pm", "12am") or 24h ("16:00", "08:00") with optional leading "at "
  const amPmRe = /(?:\bat\s+)?\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i;
  const amPmMatch = input.match(amPmRe);
  if (amPmMatch) {
    const rawHour = Number.parseInt(amPmMatch[1], 10);
    const rawMin = amPmMatch[2] ? Number.parseInt(amPmMatch[2], 10) : 0;
    const meridiem = amPmMatch[3].toLowerCase();
    if (rawHour >= 1 && rawHour <= 12 && rawMin >= 0 && rawMin <= 59) {
      let hour24 = rawHour % 12;
      if (meridiem === 'pm') {
        hour24 += 12;
      }
      const stripped = input.replace(amPmRe, ' ');
      return {
        startTime: `${pad2(hour24)}:${pad2(rawMin)}`,
        stripped,
      };
    }
  }

  const h24Re = /(?:\bat\s+)?\b([01]?\d|2[0-3]):([0-5]\d)\b/;
  const h24Match = input.match(h24Re);
  if (h24Match) {
    const hour24 = Number.parseInt(h24Match[1], 10);
    const min = Number.parseInt(h24Match[2], 10);
    if (hour24 >= 0 && hour24 <= 23 && min >= 0 && min <= 59) {
      const stripped = input.replace(h24Re, ' ');
      return {
        startTime: `${pad2(hour24)}:${pad2(min)}`,
        stripped,
      };
    }
  }

  return { startTime: '09:00', stripped: input };
}

export function parseQuickAddEvent(
  rawInput: string,
  anchorDateKey: string
): Omit<CalendarEvent, 'id'> | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const { startTime, stripped: afterTime } = extractTime(trimmed);

  const hasEvery = /\bevery\b/i.test(afterTime);
  const isDaily = /\b(?:every\s*day|everyday|daily)\b/i.test(afterTime);

  const foundDays: number[] = [];
  if (isDaily) {
    foundDays.push(0, 1, 2, 3, 4, 5, 6);
  } else {
    // Preserve natural order of appearance by scanning weekday tokens
    const matches: Array<{ index: number; day: number }> = [];
    for (const entry of WEEKDAY_TOKEN_MAP) {
      const re = new RegExp(entry.pattern.source, 'gi');
      let m: RegExpExecArray | null;
      while ((m = re.exec(afterTime)) !== null) {
        matches.push({ index: m.index, day: entry.day });
      }
    }
    matches.sort((a, b) => a.index - b.index);
    for (const m of matches) {
      if (!foundDays.includes(m.day)) {
        foundDays.push(m.day);
      }
    }
  }

  let titleWork = afterTime
    .replace(/\b(?:every\s*day|everyday|daily)\b/gi, ' ')
    .replace(/\bevery\b/gi, ' ');

  for (const entry of WEEKDAY_TOKEN_MAP) {
    titleWork = titleWork.replace(entry.pattern, ' ');
  }

  // Clean up stray connectors or punctuation left from stripped day/time tokens
  titleWork = titleWork
    .replace(/\s*,\s*/g, ' ')
    .replace(/\s+(?:and|&|on|at)\s*$/i, ' ')
    .replace(/^(?:on|at)\s+/i, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^[-–—:,]+|[-–—:,]+$/g, '')
    .trim();

  if (!titleWork) return null;

  const title = titleWork.charAt(0).toUpperCase() + titleWork.slice(1);
  const isRecurring = hasEvery || isDaily || foundDays.length > 1;

  const weekDates = getWeekDates(anchorDateKey, 1);
  const mondayKey = toLocalDateKey(weekDates[0]);

  let daysOfWeek = [...foundDays];
  let dateKey = anchorDateKey;

  if (isRecurring) {
    if (daysOfWeek.length === 0) {
      daysOfWeek = [parseLocalDateKey(anchorDateKey).getDay()];
    }
    dateKey = mondayKey;
  } else if (daysOfWeek.length === 1) {
    const targetDay = daysOfWeek[0];
    const matchDate = weekDates.find((d) => d.getDay() === targetDay);
    dateKey = matchDate ? toLocalDateKey(matchDate) : anchorDateKey;
  }

  const category = inferEventCategory(`${trimmed} ${title}`);
  const color = EVENT_CATEGORY_META[category].color;

  const event: Omit<CalendarEvent, 'id'> = {
    title,
    date: dateKey,
    startTime,
    durationMin: 60,
    category,
    color,
  };

  if (isRecurring) {
    event.recurrence = {
      type: 'weekly',
      daysOfWeek,
    };
  }

  return event;
}
