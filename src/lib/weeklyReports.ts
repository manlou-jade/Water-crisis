import { supabase } from './supabase';
import {
  CORE_WARD_SUBURBS,
  WARD_124_SUBURBS,
  isAllowedBannerWard,
} from './outageBanner';
import type { ReportedIssueRow } from '../types/committee';
import type { NoteRow } from '../types/water';
import { deduplicateNotes } from '../utils/analytics';
import { getDayKeyJHB, getJHBDateParts, JHB_TIMEZONE, parseIsoTimestamp } from '../utils/time';

export interface WeeklyStreetStat {
  street: string;
  suburb: string;
  count: number;
}

export interface WeeklySuburbStat {
  suburb: string;
  ward: string;
  count: number;
}

export interface WeeklyInfrastructureStat {
  name: string;
  count: number;
}

export interface WeeklyReportRecord {
  id: string;
  week_start: string; // YYYY-MM-DD (Monday SAST)
  week_end: string; // YYYY-MM-DD (Sunday SAST)
  ward_scope: string;
  total_outages: number;
  water_count: number;
  electricity_count: number;
  top_streets: WeeklyStreetStat[];
  top_suburbs: WeeklySuburbStat[];
  top_infrastructure: WeeklyInfrastructureStat[];
  created_at: string;
}

export interface WeeklyReportInput {
  week_start: string;
  week_end: string;
  ward_scope: string;
  total_outages: number;
  water_count: number;
  electricity_count: number;
  top_streets: WeeklyStreetStat[];
  top_suburbs: WeeklySuburbStat[];
  top_infrastructure: WeeklyInfrastructureStat[];
}

export interface WeekWindow {
  week_start: string;
  week_end: string;
  label: string;
  isCurrentWeek: boolean;
}

export interface WeekOverWeekDelta {
  delta: number;
  pct: number | null;
  label: string;
  direction: 'up' | 'down' | 'flat' | 'none';
}

const WEEKLY_REPORTS_STORAGE_KEY = 'water_watch_weekly_reports_v1';

export const WEEKLY_REPORTS_SETUP_SQL = `-- Run once in Supabase Dashboard -> SQL Editor
create extension if not exists pgcrypto;

create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  week_end date not null,
  ward_scope text not null default 'Wards 54 & 55',
  total_outages integer not null default 0,
  water_count integer not null default 0,
  electricity_count integer not null default 0,
  top_streets jsonb not null default '[]'::jsonb,
  top_suburbs jsonb not null default '[]'::jsonb,
  top_infrastructure jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint weekly_reports_week_scope_unique unique (week_start, week_end, ward_scope)
);

alter table public.weekly_reports enable row level security;

drop policy if exists "Admins and WCC members can view weekly reports" on public.weekly_reports;
create policy "Admins and WCC members can view weekly reports"
  on public.weekly_reports for select
  to authenticated
  using (
    exists (
      select 1 from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role in ('admin', 'wcc_member', 'member')
    )
  );

drop policy if exists "Only admins can insert weekly reports" on public.weekly_reports;
create policy "Only admins can insert weekly reports"
  on public.weekly_reports for insert
  to authenticated
  with check (
    exists (
      select 1 from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  );

drop policy if exists "Only admins can update weekly reports" on public.weekly_reports;
create policy "Only admins can update weekly reports"
  on public.weekly_reports for update
  to authenticated
  using (
    exists (
      select 1 from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  );

grant select, insert, update, delete on public.weekly_reports to authenticated;

-- Automated weekly pg_cron schedule (every Monday 06:00 SAST / 04:00 UTC)
-- Enable pg_cron in Database -> Extensions, then run:
-- select cron.schedule('water-watch-weekly-snapshot', '0 4 * * 1',
--   $$select public.generate_weekly_report_snapshot();$$);`;

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function addDaysToYmd(ymd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMondayOfWeekYmd(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const day = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDaysToYmd(ymd, diffToMon);
}

export function formatWeekRangeLabel(weekStart: string, weekEnd: string): string {
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStart);
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekEnd);
  if (!startMatch || !endMatch) return `${weekStart} – ${weekEnd}`;

  const sDate = new Date(
    Date.UTC(Number(startMatch[1]), Number(startMatch[2]) - 1, Number(startMatch[3]), 12)
  );
  const eDate = new Date(
    Date.UTC(Number(endMatch[1]), Number(endMatch[2]) - 1, Number(endMatch[3]), 12)
  );

  const sameYear = startMatch[1] === endMatch[1];
  const sLabel = new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(sDate);

  const eLabel = new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(eDate);

  return `${sLabel} – ${eLabel}`;
}

export function getRecentWeekWindows(
  notes: NoteRow[],
  issues: ReportedIssueRow[],
  now: Date = new Date()
): WeekWindow[] {
  const { year, month, day } = getJHBDateParts(now);
  const todayYmd = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const currentMonday = getMondayOfWeekYmd(todayYmd);

  const mondaySet = new Set<string>([
    currentMonday,
    addDaysToYmd(currentMonday, -7),
    addDaysToYmd(currentMonday, -14),
    addDaysToYmd(currentMonday, -21),
    addDaysToYmd(currentMonday, -28),
  ]);

  for (const n of notes) {
    const dt = parseIsoTimestamp(n.created);
    if (!dt) continue;
    mondaySet.add(getMondayOfWeekYmd(getDayKeyJHB(dt)));
  }

  for (const iss of issues) {
    if (!iss.report_date) continue;
    const raw = iss.report_date.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      mondaySet.add(getMondayOfWeekYmd(raw));
    } else {
      const dt = parseIsoTimestamp(raw);
      if (dt) mondaySet.add(getMondayOfWeekYmd(getDayKeyJHB(dt)));
    }
  }

  return Array.from(mondaySet)
    .filter((mon) => mon <= currentMonday)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 12)
    .map((mon) => {
      const sun = addDaysToYmd(mon, 6);
      const isCurrentWeek = mon === currentMonday;
      return {
        week_start: mon,
        week_end: sun,
        label: `${formatWeekRangeLabel(mon, sun)}${isCurrentWeek ? ' (Current Week)' : ''}`,
        isCurrentWeek,
      };
    });
}

function normalizeText(value: string | null | undefined): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function classifyUtilityFromText(
  text: string,
  supplyIssueHint?: number,
  categoryHint?: string | null
): { water: boolean; electricity: boolean } {
  const cat = normalizeText(categoryHint).toLowerCase();
  if (cat === 'both' || cat === 'water & electricity') {
    return { water: true, electricity: true };
  }
  if (cat === 'electricity' || cat === 'city power' || cat === 'power') {
    return { water: false, electricity: true };
  }
  if (cat === 'water') {
    return { water: true, electricity: false };
  }

  const lower = text.toLowerCase();
  const hasPower =
    /\b(electric|electricity|city power|substation|transformer|load\s?shedding|load\s?reduction|cable|blackout|eskom|power\s+(?:out|outage|trip|tripped|failure|supply)|no power)\b/.test(
      lower
    );
  const hasWater =
    supplyIssueHint === 1 ||
    /\b(water|pipe|burst|leak|reservoir|valve|hydrant|pressure|johannesburg water|joburg water|jw|rand water|sewer|tap|supply|tanker)\b/.test(
      lower
    );

  return {
    water: hasWater || !hasPower,
    electricity: hasPower,
  };
}

const STREET_EXTRACT_RE =
  /\b((?:[A-Z][\w'’-]*\s){1,3}(?:Road|Street|Avenue|Drive|Lane|Crescent|Way|Boulevard|Close|Rd|St|Ave))\b/gi;
const INFRA_EXTRACT_RE =
  /\b((?:[A-Z][\w'’-]*\s){1,3}(?:Reservoir|Water Tower|Tower|Pump Station|Substation))\b/gi;

function extractSuburbAndWardFromAddress(
  address: string,
  ward124Enabled: boolean
): { suburb: string; ward: string } | null {
  const lower = address.toLowerCase();
  const catalog = ward124Enabled
    ? [...CORE_WARD_SUBURBS, ...WARD_124_SUBURBS]
    : CORE_WARD_SUBURBS;

  for (const entry of catalog) {
    if (lower.includes(entry.suburb.toLowerCase())) {
      return entry;
    }
  }
  return null;
}

function extractStreetFromAddress(address: string): string | null {
  const firstPart = address.split(',')[0]?.trim() ?? '';
  if (!firstPart) return null;
  // Strip leading house number e.g. "14 Rifle Range Rd" -> "Rifle Range Rd"
  const stripped = firstPart.replace(/^\d+[a-zA-Z]?\s+/, '').trim();
  const match = stripped.match(STREET_EXTRACT_RE);
  if (match && match[0]) {
    return match[0].replace(/^(The|At|On|In|Near|Along)\s+/i, '').trim();
  }
  if (stripped.length >= 4 && !/^\d+$/.test(stripped)) {
    return stripped;
  }
  return null;
}

function getIssueYmd(issue: ReportedIssueRow): string | null {
  const raw = normalizeText(issue.report_date);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dt = parseIsoTimestamp(raw);
  return dt ? getDayKeyJHB(dt) : null;
}

export function buildWeeklySnapshotInput({
  notes,
  issues,
  weekStart,
  weekEnd,
  ward124Enabled,
}: {
  notes: NoteRow[];
  issues: ReportedIssueRow[];
  weekStart: string;
  weekEnd: string;
  ward124Enabled: boolean;
}): WeeklyReportInput {
  const ward_scope = ward124Enabled ? 'Wards 54, 55 & 124' : 'Wards 54 & 55';

  // 1. Filter SePush notes within [weekStart, weekEnd] SAST for allowed wards
  const notesInWeek = notes.filter((n) => {
    if (!isAllowedBannerWard(n.ward, ward124Enabled)) return false;
    const dt = parseIsoTimestamp(n.created);
    if (!dt) return false;
    const ymd = getDayKeyJHB(dt);
    if (ymd < weekStart || ymd > weekEnd) return false;
    if (n.supply_issue === 1) return true;
    const lower = n.body.toLowerCase();
    return /\b(no water|water is off|low pressure|outage|no power|city power|substation)\b/.test(
      lower
    );
  });

  const dedupedNotes = deduplicateNotes(notesInWeek);

  // 2. Filter JW & City Power reported_issues within [weekStart, weekEnd]
  const seenIssueKeys = new Set<string>();
  const issuesInWeek: ReportedIssueRow[] = [];
  for (const iss of issues) {
    const ymd = getIssueYmd(iss);
    if (!ymd || ymd < weekStart || ymd > weekEnd) continue;
    const ref = normalizeText(iss.ref_no).toLowerCase();
    const key = ref || `${ymd}::${normalizeText(iss.address).toLowerCase()}::${normalizeText(iss.details).toLowerCase()}`;
    if (seenIssueKeys.has(key)) continue;
    seenIssueKeys.add(key);
    issuesInWeek.push(iss);
  }

  let water_count = 0;
  let electricity_count = 0;

  // Street map keyed by lowercase street name
  const streetMap = new Map<
    string,
    { street: string; suburbCounts: Map<string, number>; count: number }
  >();

  const recordStreet = (rawStreet: string, suburb: string) => {
    const clean = rawStreet.replace(/^(The|At|On|In|Near|Along)\s+/i, '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    let entry = streetMap.get(key);
    if (!entry) {
      entry = { street: clean, suburbCounts: new Map(), count: 0 };
      streetMap.set(key, entry);
    }
    entry.count += 1;
    const sub = suburb || 'Multiple / Unspecified';
    entry.suburbCounts.set(sub, (entry.suburbCounts.get(sub) ?? 0) + 1);
  };

  // Infrastructure map keyed by lowercase name
  const infraMap = new Map<string, { name: string; count: number }>();
  const recordInfra = (rawInfra: string) => {
    const clean = rawInfra.replace(/^(The|At|On|In|Near|Along)\s+/i, '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const existing = infraMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      infraMap.set(key, { name: clean, count: 1 });
    }
  };

  // Suburb map (matching Most Affected Suburbs: unique per suburb + day + normalized body)
  const suburbMap = new Map<
    string,
    { suburb: string; ward: string; seenKeys: Set<string>; count: number }
  >();
  const recordSuburb = (suburb: string, ward: string, uniqueKey: string) => {
    if (!suburb) return;
    let entry = suburbMap.get(suburb);
    if (!entry) {
      entry = { suburb, ward, seenKeys: new Set(), count: 0 };
      suburbMap.set(suburb, entry);
    }
    if (entry.seenKeys.has(uniqueKey)) return;
    entry.seenKeys.add(uniqueKey);
    entry.count += 1;
  };

  for (const dn of dedupedNotes) {
    const util = classifyUtilityFromText(dn.body, dn.supply_issue);
    if (util.water) water_count += 1;
    if (util.electricity) electricity_count += 1;

    const primarySuburb = dn.suburbs.length === 1 ? dn.suburbs[0] : dn.suburbs.slice(0, 2).join(', ');
    for (const s of new Set(dn.streets)) {
      recordStreet(s, primarySuburb || 'Wards 54/55');
    }
    for (const inf of new Set(dn.infrastructure)) {
      recordInfra(inf);
    }
  }

  for (const n of notesInWeek) {
    if (!n.suburb) continue;
    const dt = parseIsoTimestamp(n.created);
    const dayKey = dt ? getDayKeyJHB(dt) : n.created;
    const normBody = n.body.trim().replace(/\s+/g, ' ').toLowerCase();
    recordSuburb(n.suburb, n.ward, `${dayKey}::${normBody}`);
  }

  for (const iss of issuesInWeek) {
    const combinedText = `${iss.address ?? ''} ${iss.details ?? ''}`;
    const util = classifyUtilityFromText(combinedText, undefined, iss.category);
    if (util.water) water_count += 1;
    if (util.electricity) electricity_count += 1;

    const matchedSuburb = iss.address
      ? extractSuburbAndWardFromAddress(iss.address, ward124Enabled)
      : null;

    const streetName = iss.address ? extractStreetFromAddress(iss.address) : null;
    if (streetName) {
      recordStreet(streetName, matchedSuburb?.suburb ?? 'Wards 54/55');
    }

    const infraMatches = combinedText.match(INFRA_EXTRACT_RE) ?? [];
    for (const inf of new Set(infraMatches)) {
      recordInfra(inf);
    }

    if (matchedSuburb) {
      const ymd = getIssueYmd(iss) ?? '';
      recordSuburb(
        matchedSuburb.suburb,
        matchedSuburb.ward,
        `issue::${ymd}::${normalizeText(iss.ref_no || iss.address || iss.details).toLowerCase()}`
      );
    }
  }

  const top_streets: WeeklyStreetStat[] = Array.from(streetMap.values())
    .map((entry) => {
      let bestSuburb = 'Wards 54/55';
      let bestCount = -1;
      for (const [sub, cnt] of entry.suburbCounts.entries()) {
        if (cnt > bestCount) {
          bestSuburb = sub;
          bestCount = cnt;
        }
      }
      return {
        street: entry.street,
        suburb: bestSuburb,
        count: entry.count,
      };
    })
    .sort((a, b) => b.count - a.count || a.street.localeCompare(b.street))
    .slice(0, 15);

  const top_suburbs: WeeklySuburbStat[] = Array.from(suburbMap.values())
    .map((entry) => ({
      suburb: entry.suburb,
      ward: entry.ward,
      count: entry.count,
    }))
    .sort((a, b) => b.count - a.count || a.suburb.localeCompare(b.suburb))
    .slice(0, 15);

  const top_infrastructure: WeeklyInfrastructureStat[] = Array.from(infraMap.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 12);

  return {
    week_start: weekStart,
    week_end: weekEnd,
    ward_scope,
    total_outages: dedupedNotes.length + issuesInWeek.length,
    water_count,
    electricity_count,
    top_streets,
    top_suburbs,
    top_infrastructure,
  };
}

function normalizeWeeklyReportRow(raw: Record<string, unknown>): WeeklyReportRecord {
  const parseArr = <T>(val: unknown): T[] => {
    if (Array.isArray(val)) return val as T[];
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? (parsed as T[]) : [];
      } catch {
        return [];
      }
    }
    return [];
  };

  return {
    id: String(raw.id ?? `${raw.week_start ?? ''}_${raw.ward_scope ?? ''}`),
    week_start: String(raw.week_start ?? ''),
    week_end: String(raw.week_end ?? ''),
    ward_scope: String(raw.ward_scope ?? 'Wards 54 & 55'),
    total_outages: Number(raw.total_outages ?? 0) || 0,
    water_count: Number(raw.water_count ?? 0) || 0,
    electricity_count: Number(raw.electricity_count ?? 0) || 0,
    top_streets: parseArr<WeeklyStreetStat>(raw.top_streets),
    top_suburbs: parseArr<WeeklySuburbStat>(raw.top_suburbs),
    top_infrastructure: parseArr<WeeklyInfrastructureStat>(raw.top_infrastructure),
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

export function loadLocalWeeklyReports(): WeeklyReportRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WEEKLY_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeWeeklyReportRow(item as Record<string, unknown>))
      .sort((a, b) => b.week_start.localeCompare(a.week_start));
  } catch {
    return [];
  }
}

export function saveLocalWeeklyReports(rows: WeeklyReportRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = [...rows].sort(
      (a, b) =>
        b.week_start.localeCompare(a.week_start) ||
        b.created_at.localeCompare(a.created_at)
    );
    window.localStorage.setItem(WEEKLY_REPORTS_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore quota errors
  }
}

export async function fetchWeeklyReports(): Promise<{
  reports: WeeklyReportRecord[];
  supabaseAvailable: boolean;
  needsTableSetup: boolean;
  error: string | null;
}> {
  const local = loadLocalWeeklyReports();

  try {
    const { data, error } = await supabase
      .from('weekly_reports')
      .select('*')
      .order('week_start', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) {
        return {
          reports: local,
          supabaseAvailable: false,
          needsTableSetup: true,
          error: null,
        };
      }
      return {
        reports: local,
        supabaseAvailable: false,
        needsTableSetup: false,
        error: error.message || 'Unable to load weekly reports.',
      };
    }

    const remote = ((data as Record<string, unknown>[] | null) ?? []).map(normalizeWeeklyReportRow);
    // Merge remote with any locally cached reports not yet persisted remotely
    const mergedMap = new Map<string, WeeklyReportRecord>();
    for (const r of local) {
      mergedMap.set(`${r.week_start}::${r.ward_scope}`, r);
    }
    for (const r of remote) {
      mergedMap.set(`${r.week_start}::${r.ward_scope}`, r);
    }
    const merged = Array.from(mergedMap.values()).sort(
      (a, b) =>
        b.week_start.localeCompare(a.week_start) ||
        b.created_at.localeCompare(a.created_at)
    );
    saveLocalWeeklyReports(merged);

    return {
      reports: merged,
      supabaseAvailable: true,
      needsTableSetup: false,
      error: null,
    };
  } catch {
    return {
      reports: local,
      supabaseAvailable: false,
      needsTableSetup: false,
      error: null,
    };
  }
}

export async function saveWeeklyReportSnapshot(input: WeeklyReportInput): Promise<{
  report: WeeklyReportRecord;
  syncedToSupabase: boolean;
  needsTableSetup: boolean;
  error: string | null;
}> {
  const localFallback: WeeklyReportRecord = {
    id: `local_${input.week_start}_${input.week_end}_${input.ward_scope.replace(/\W+/g, '_')}`,
    ...input,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('weekly_reports')
      .upsert(
        {
          week_start: input.week_start,
          week_end: input.week_end,
          ward_scope: input.ward_scope,
          total_outages: input.total_outages,
          water_count: input.water_count,
          electricity_count: input.electricity_count,
          top_streets: input.top_streets,
          top_suburbs: input.top_suburbs,
          top_infrastructure: input.top_infrastructure,
        },
        { onConflict: 'week_start,week_end,ward_scope' }
      )
      .select('*')
      .single();

    if (error) {
      const existingLocal = loadLocalWeeklyReports().filter(
        (r) => !(r.week_start === input.week_start && r.ward_scope === input.ward_scope)
      );
      saveLocalWeeklyReports([localFallback, ...existingLocal]);

      if (isMissingTableError(error)) {
        return {
          report: localFallback,
          syncedToSupabase: false,
          needsTableSetup: true,
          error: null,
        };
      }
      return {
        report: localFallback,
        syncedToSupabase: false,
        needsTableSetup: false,
        error: error.message || 'Saved locally, but Supabase sync failed.',
      };
    }

    const saved = normalizeWeeklyReportRow(data as Record<string, unknown>);
    const existingLocal = loadLocalWeeklyReports().filter(
      (r) => !(r.week_start === saved.week_start && r.ward_scope === saved.ward_scope)
    );
    saveLocalWeeklyReports([saved, ...existingLocal]);

    return {
      report: saved,
      syncedToSupabase: true,
      needsTableSetup: false,
      error: null,
    };
  } catch (err) {
    const existingLocal = loadLocalWeeklyReports().filter(
      (r) => !(r.week_start === input.week_start && r.ward_scope === input.ward_scope)
    );
    saveLocalWeeklyReports([localFallback, ...existingLocal]);
    return {
      report: localFallback,
      syncedToSupabase: false,
      needsTableSetup: false,
      error: err instanceof Error ? err.message : 'Saved locally; remote sync unavailable.',
    };
  }
}

export function computeWeekOverWeekDelta(
  current: WeeklyReportRecord,
  previous: WeeklyReportRecord | null
): WeekOverWeekDelta {
  if (!previous) {
    return {
      delta: 0,
      pct: null,
      label: 'First recorded week',
      direction: 'none',
    };
  }

  const delta = current.total_outages - previous.total_outages;
  if (previous.total_outages === 0) {
    if (current.total_outages === 0) {
      return { delta: 0, pct: 0, label: '0% vs previous week', direction: 'flat' };
    }
    return {
      delta,
      pct: null,
      label: `+${current.total_outages} outages vs previous week`,
      direction: 'up',
    };
  }

  const pct = Math.round((delta / previous.total_outages) * 100);
  if (pct > 0) {
    return { delta, pct, label: `+${pct}% vs previous week`, direction: 'up' };
  }
  if (pct < 0) {
    return { delta, pct, label: `${pct}% vs previous week`, direction: 'down' };
  }
  return { delta: 0, pct: 0, label: '0% vs previous week', direction: 'flat' };
}

export function formatWeeklyReportPlainText(
  report: WeeklyReportRecord,
  wow: WeekOverWeekDelta
): string {
  const weekLabel = formatWeekRangeLabel(report.week_start, report.week_end);
  const repeatStreets = report.top_streets.filter((s) => s.count >= 3);

  const lines: string[] = [
    `WATER WATCH WEEKLY SNAPSHOT REPORT`,
    `Period: ${weekLabel} (${report.week_start} to ${report.week_end})`,
    `Scope: ${report.ward_scope}`,
    `Comparison: ${wow.label}`,
    ``,
    `SUMMARY`,
    `- Total Outages: ${report.total_outages}`,
    `- Water Outages: ${report.water_count}`,
    `- Electricity Outages: ${report.electricity_count}`,
    `- Repeat Streets (3+ mentions): ${repeatStreets.length}`,
    ``,
    `MOST AFFECTED SUBURBS`,
    ...(report.top_suburbs.length > 0
      ? report.top_suburbs.slice(0, 8).map((s, i) => `${i + 1}. ${s.suburb} (W${s.ward}) — ${s.count}`)
      : ['No affected suburbs recorded.']),
    ``,
    `MOST MENTIONED STREETS`,
    ...(report.top_streets.length > 0
      ? report.top_streets
          .slice(0, 10)
          .map(
            (s, i) =>
              `${i + 1}. ${s.street} (${s.suburb}) — ${s.count}${s.count >= 3 ? ' [3+ REPEAT]' : ''}`
          )
      : ['No street mentions recorded.']),
    ``,
    `MOST MENTIONED RESERVOIRS & TOWERS`,
    ...(report.top_infrastructure.length > 0
      ? report.top_infrastructure.slice(0, 8).map((inf, i) => `${i + 1}. ${inf.name} — ${inf.count}`)
      : ['No reservoir or tower mentions recorded.']),
  ];

  return lines.join('\n');
}

export function buildWeeklyReportMailtoUrl(
  adminEmail: string,
  report: WeeklyReportRecord,
  wow: WeekOverWeekDelta
): string {
  const weekLabel = formatWeekRangeLabel(report.week_start, report.week_end);
  const subject = `Water Watch Weekly Snapshot (${weekLabel}) — ${report.ward_scope}`;
  const body = formatWeeklyReportPlainText(report, wow);
  const recipient = adminEmail.trim();
  return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
