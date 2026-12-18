const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats a Date into a local YYYY-MM-DD calendar key without UTC conversion.
 */
export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

/**
 * Parses YYYY-MM-DD into a local-noon Date (12:00:00) to avoid DST midnight shifts.
 */
export function parseLocalDateKey(key: string): Date {
  if (!DATE_KEY_RE.test(key)) {
    throw new Error(`Invalid local date key: "${key}" (expected YYYY-MM-DD)`);
  }
  const [yStr, mStr, dStr] = key.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    throw new Error(`Invalid calendar date key: "${key}"`);
  }
  return d;
}

function toLocalNoon(dateOrKey: Date | string): Date {
  if (typeof dateOrKey === 'string') {
    return parseLocalDateKey(dateOrKey);
  }
  return new Date(
    dateOrKey.getFullYear(),
    dateOrKey.getMonth(),
    dateOrKey.getDate(),
    12,
    0,
    0,
    0
  );
}

export function addDays(dateOrKey: Date | string, deltaDays: number): Date {
  const d = toLocalNoon(dateOrKey);
  d.setDate(d.getDate() + deltaDays);
  return d;
}

export function addDaysKey(dateOrKey: Date | string, deltaDays: number): string {
  return toLocalDateKey(addDays(dateOrKey, deltaDays));
}

export function getPastDateKeys(
  anchorDate: Date | string = new Date(),
  count = 14
): string[] {
  if (count <= 0) return [];
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(addDaysKey(anchorDate, -offset));
  }
  return keys;
}

export function getDateStripKeys(
  anchorDate: Date | string = new Date(),
  daysBefore = 6,
  daysAfter = 7
): string[] {
  const keys: string[] = [];
  for (let offset = -daysBefore; offset <= daysAfter; offset += 1) {
    keys.push(addDaysKey(anchorDate, offset));
  }
  return keys;
}

export function getWeekDates(
  anchorDate: Date | string = new Date(),
  weekStartsOn: 0 | 1 = 1
): Date[] {
  const anchor = toLocalNoon(anchorDate);
  const dayOfWeek = anchor.getDay();
  const diffToStart = (dayOfWeek - weekStartsOn + 7) % 7;
  const start = addDays(anchor, -diffToStart);
  const days: Date[] = [];
  for (let i = 0; i < 7; i += 1) {
    days.push(addDays(start, i));
  }
  return days;
}

export function getMonthGridDates(
  year: number,
  monthIndex0: number,
  weekStartsOn: 0 | 1 = 1
): Date[] {
  const firstOfMonth = new Date(year, monthIndex0, 1, 12, 0, 0, 0);
  const firstDayOfWeek = firstOfMonth.getDay();
  const leadingDays = (firstDayOfWeek - weekStartsOn + 7) % 7;

  const daysInMonth = new Date(year, monthIndex0 + 1, 0, 12, 0, 0, 0).getDate();
  const totalCells = leadingDays + daysInMonth > 35 ? 42 : 35;

  const gridStart = addDays(firstOfMonth, -leadingDays);
  const dates: Date[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    dates.push(addDays(gridStart, i));
  }
  return dates;
}

export function formatDisplayDate(
  dateOrKey: Date | string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }
): string {
  const d = toLocalNoon(dateOrKey);
  return new Intl.DateTimeFormat('en-US', options).format(d);
}

export function isSameDay(a: Date | string, b: Date | string): boolean {
  return toLocalDateKey(toLocalNoon(a)) === toLocalDateKey(toLocalNoon(b));
}

export function getDaysUntil(
  targetKey: string,
  fromDateOrKey: Date | string = new Date()
): number {
  const targetNoon = parseLocalDateKey(targetKey);
  const fromNoon = toLocalNoon(fromDateOrKey);
  return Math.round((targetNoon.getTime() - fromNoon.getTime()) / 86_400_000);
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
