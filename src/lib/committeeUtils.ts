import type { CommitteeMember } from '../types/committee';
import { getJHBDateParts, JHB_TIMEZONE, parseIsoTimestamp } from '../utils/time';

export function getTodayDateKeyJHB(reference: Date = new Date()): string {
  const { year, month, day } = getJHBDateParts(reference);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return dateKey;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function getCalendarDaysSinceJHB(
  dateInput: string | Date | null | undefined,
  referenceDate: Date = new Date()
): number | null {
  if (!dateInput) return null;

  let fromParts: { year: number; month: number; day: number } | null = null;
  if (dateInput instanceof Date) {
    if (Number.isNaN(dateInput.getTime())) return null;
    fromParts = getJHBDateParts(dateInput);
  } else {
    const trimmed = String(dateInput).trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      fromParts = {
        year: Number(dateOnlyMatch[1]),
        month: Number(dateOnlyMatch[2]),
        day: Number(dateOnlyMatch[3]),
      };
    } else {
      const parsed = parseIsoTimestamp(trimmed);
      if (!parsed) return null;
      fromParts = getJHBDateParts(parsed);
    }
  }

  const toParts = getJHBDateParts(referenceDate);
  const fromUtc = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toUtc = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86400000));
}

export function formatJHBDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const trimmed = String(value).trim();
  if (!trimmed) return '—';

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const dt = dateOnlyMatch
    ? new Date(`${trimmed}T12:00:00+02:00`)
    : parseIsoTimestamp(trimmed);

  if (!dt || Number.isNaN(dt.getTime())) return trimmed;

  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export const COMMITTEE_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/185TIbzl6_ujc43IRfD-tsnwDdhgPJD_E';

export function formatMemberDisplayName(
  member: Pick<CommitteeMember, 'full_name' | 'job_title' | 'email'> | null | undefined,
  includeJobTitle = true
): string {
  if (!member) return 'Unknown member';
  const name = member.full_name?.trim() || member.email?.trim() || 'Committee member';
  const title = member.job_title?.trim();
  if (includeJobTitle && title) {
    return `${name} (${title})`;
  }
  return name;
}

export function isValidHttpsUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
