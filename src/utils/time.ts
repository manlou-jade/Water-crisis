import type { TimeRange } from '../types/water';

export const JHB_TIMEZONE = 'Africa/Johannesburg';

export function parseIsoTimestamp(ts: string | null | undefined): Date | null {
  if (!ts || !ts.trim()) return null;
  const parsed = new Date(ts.trim());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getJHBDateParts(date: Date): { year: number; month: number; day: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JHB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '1970');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  return { year, month, day };
}

export function formatJHBDateTime(ts: string): string {
  const date = parseIsoTimestamp(ts);
  if (!date) return ts;
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatJHBShortDateTime(ts: string): string {
  const date = parseIsoTimestamp(ts);
  if (!date) return ts;
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function getISOWeekKeyJHB(date: Date): string {
  const { year, month, day } = getJHBDateParts(date);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

export function getISOWeekMondayUTC(weekKey: string): Date | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) return null;
  const isoYear = Number(match[1]);
  const weekNo = Number(match[2]);
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const week1Monday = new Date(jan4.getTime() - (jan4Day - 1) * 86400000);
  return new Date(week1Monday.getTime() + (weekNo - 1) * 7 * 86400000);
}

export function formatISOWeekShortLabel(weekKey: string): string {
  const monday = getISOWeekMondayUTC(weekKey);
  if (!monday) return weekKey;
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(monday);
}

export function formatISOWeekFullLabel(weekKey: string): string {
  const monday = getISOWeekMondayUTC(weekKey);
  if (!monday) return weekKey;
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  const fmtStart = new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(monday);
  const fmtEnd = new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(sunday);
  const weekNum = weekKey.split('-W')[1];
  return `Week ${Number(weekNum)} (${fmtStart} – ${fmtEnd})`;
}

export function getMonthKeyJHB(date: Date): string {
  const { year, month } = getJHBDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatMonthShortLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15));
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    month: 'short',
    year: '2-digit',
  }).format(d);
}

export function formatMonthFullLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15));
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function getLast4ISOWeeks(referenceDate: Date): string[] {
  const { year, month, day } = getJHBDateParts(referenceDate);
  const anchorUTC = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const keys: string[] = [];
  for (let i = 3; i >= 0; i--) {
    const d = new Date(anchorUTC.getTime() - i * 7 * 86400000);
    keys.push(getISOWeekKeyJHB(d));
  }
  return keys;
}

export function enumerateISOWeeksBetween(startKey: string, endKey: string): string[] {
  const startMonday = getISOWeekMondayUTC(startKey);
  const endMonday = getISOWeekMondayUTC(endKey);
  if (!startMonday || !endMonday || startMonday > endMonday) return [startKey];

  const keys: string[] = [];
  let cursor = startMonday.getTime();
  let guard = 0;
  while (cursor <= endMonday.getTime() && guard < 260) {
    const d = new Date(cursor + 12 * 3600000);
    keys.push(getISOWeekKeyJHB(d));
    cursor += 7 * 86400000;
    guard++;
  }
  return keys;
}

export function getDayKeyJHB(date: Date): string {
  const { year, month, day } = getJHBDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatDayShortLabel(dayKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) return dayKey;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(d);
}

export function formatDayFullLabel(dayKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) return dayKey;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function enumerateDaysBetween(startKey: string, endKey: string): string[] {
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startKey);
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endKey);
  if (!startMatch || !endMatch) return [startKey];

  const startMs = Date.UTC(Number(startMatch[1]), Number(startMatch[2]) - 1, Number(startMatch[3]));
  const endMs = Date.UTC(Number(endMatch[1]), Number(endMatch[2]) - 1, Number(endMatch[3]));
  if (startMs > endMs) return [startKey];

  const spanDays = Math.floor((endMs - startMs) / 86400000);
  const effectiveStart = spanDays > 370 ? endMs - 365 * 86400000 : startMs;

  const keys: string[] = [];
  for (let cursor = effectiveStart; cursor <= endMs; cursor += 86400000) {
    const d = new Date(cursor);
    keys.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate()
      ).padStart(2, '0')}`
    );
  }
  return keys;
}

export function enumerateMonthsBetween(startKey: string, endKey: string): string[] {
  const startMatch = /^(\d{4})-(\d{2})$/.exec(startKey);
  const endMatch = /^(\d{4})-(\d{2})$/.exec(endKey);
  if (!startMatch || !endMatch) return [startKey];

  let year = Number(startMatch[1]);
  let month = Number(startMatch[2]);
  const endYear = Number(endMatch[1]);
  const endMonth = Number(endMatch[2]);

  const keys: string[] = [];
  let guard = 0;
  while ((year < endYear || (year === endYear && month <= endMonth)) && guard < 120) {
    keys.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    guard++;
  }
  return keys;
}

function subtractMonthsJHB(now: Date, months: number): Date {
  const { year, month, day } = getJHBDateParts(now);
  const totalMonths = year * 12 + (month - 1) - months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const maxDayInTarget = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInTarget);
  const iso = `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}T00:00:00+02:00`;
  return new Date(iso);
}

export function isWithinTimeRange(date: Date, range: TimeRange, now: Date): boolean {
  if (range === 'all') return true;
  if (range === '1d') {
    return date.getTime() >= now.getTime() - 86400000;
  }
  if (range === '7d') {
    return date.getTime() >= now.getTime() - 7 * 86400000;
  }
  if (range === 'this_month') {
    const { year, month } = getJHBDateParts(now);
    const startOfMonth = new Date(
      `${year}-${String(month).padStart(2, '0')}-01T00:00:00+02:00`
    );
    return date.getTime() >= startOfMonth.getTime();
  }
  if (range === '30d') {
    return date.getTime() >= now.getTime() - 30 * 86400000;
  }
  if (range === '3m') {
    return date.getTime() >= subtractMonthsJHB(now, 3).getTime();
  }
  if (range === '6m') {
    return date.getTime() >= subtractMonthsJHB(now, 6).getTime();
  }
  if (range === '1y') {
    return date.getTime() >= subtractMonthsJHB(now, 12).getTime();
  }
  return true;
}
