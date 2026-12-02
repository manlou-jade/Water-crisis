import Papa from 'papaparse';
import type {
  DeduplicatedNote,
  HealthState,
  HotspotSuburb,
  MentionCount,
  NoteRow,
  RunRow,
  SourceType,
  SuburbCount,
  SuburbStatus,
  SummaryStats,
  TimeRange,
  TrendGranularity,
  TrendPoint,
  WardFilter,
} from '../types/water';
import {
  enumerateDaysBetween,
  enumerateISOWeeksBetween,
  enumerateMonthsBetween,
  formatDayFullLabel,
  formatDayShortLabel,
  formatISOWeekFullLabel,
  formatISOWeekShortLabel,
  formatMonthFullLabel,
  formatMonthShortLabel,
  getDayKeyJHB,
  getISOWeekKeyJHB,
  getLast4ISOWeeks,
  getMonthKeyJHB,
  isWithinTimeRange,
  parseIsoTimestamp,
} from './time';

function splitPipeList(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeHealth(raw: string | undefined | null): HealthState {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === 'HEALTHY' || upper === 'DEGRADED' || upper === 'CRITICAL' || upper === 'UNKNOWN') {
    return upper;
  }
  return 'UNKNOWN';
}

function normalizeSourceType(raw: string | undefined | null): SourceType {
  return (raw ?? '').trim() === 'official_mention' ? 'official_mention' : 'other';
}

export function parseNotesCsv(csvText: string): NoteRow[] {
  const result = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (result.errors.length > 0 && result.data.length === 0) {
    throw new Error(`Unable to parse notes.csv: ${result.errors[0].message}`);
  }

  return result.data
    .filter((row) => row.suburb || row.body || row.created)
    .map((row) => ({
      suburb: (row.suburb ?? '').trim(),
      ward: (row.ward ?? '').trim(),
      created: (row.created ?? '').trim(),
      last_active: (row.last_active ?? '').trim(),
      body: (row.body ?? '').trim(),
      streets: splitPipeList(row.streets),
      infrastructure: splitPipeList(row.infrastructure),
      supply_issue: Number(row.supply_issue) === 1 ? 1 : 0,
      source_type: normalizeSourceType(row.source_type),
    }));
}

export function parseRunsCsv(csvText: string): RunRow[] {
  const result = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (result.errors.length > 0 && result.data.length === 0) {
    throw new Error(`Unable to parse runs.csv: ${result.errors[0].message}`);
  }

  return result.data
    .filter((row) => row.suburb && row.fetched_at)
    .map((row) => {
      const rawReports = (row.current_reports ?? '').trim();
      const parsedReports = rawReports === '' ? null : Number(rawReports);
      return {
        suburb: (row.suburb ?? '').trim(),
        ward: (row.ward ?? '').trim(),
        fetched_at: (row.fetched_at ?? '').trim(),
        health: normalizeHealth(row.health),
        current_reports:
          parsedReports !== null && !Number.isNaN(parsedReports) ? parsedReports : null,
      };
    });
}

export function matchesWard(itemWard: string, wardFilter: WardFilter): boolean {
  if (wardFilter === 'all') return true;
  const parts = itemWard
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.includes(wardFilter);
}

export function getSuburbOptions(
  notes: NoteRow[],
  runs: RunRow[],
  wardFilter: WardFilter
): string[] {
  const set = new Set<string>();
  for (const r of runs) {
    if (r.suburb && matchesWard(r.ward, wardFilter)) {
      set.add(r.suburb);
    }
  }
  for (const n of notes) {
    if (n.suburb && matchesWard(n.ward, wardFilter)) {
      set.add(n.suburb);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getLatestDataTimestamp(runs: RunRow[]): string | null {
  let latestMs = -Infinity;
  let latestStr: string | null = null;
  for (const r of runs) {
    const dt = parseIsoTimestamp(r.fetched_at);
    if (dt && dt.getTime() > latestMs) {
      latestMs = dt.getTime();
      latestStr = r.fetched_at;
    }
  }
  return latestStr;
}

export function getLatestSuburbStatuses(
  runs: RunRow[],
  wardFilter: WardFilter,
  suburbFilter: string
): SuburbStatus[] {
  const latestMap = new Map<string, { ms: number; row: RunRow }>();
  for (const r of runs) {
    if (!matchesWard(r.ward, wardFilter)) continue;
    if (suburbFilter !== 'all' && r.suburb !== suburbFilter) continue;
    const dt = parseIsoTimestamp(r.fetched_at);
    const ms = dt ? dt.getTime() : 0;
    const existing = latestMap.get(r.suburb);
    if (!existing || ms >= existing.ms) {
      latestMap.set(r.suburb, { ms, row: r });
    }
  }

  const order: Record<HealthState, number> = {
    CRITICAL: 0,
    DEGRADED: 1,
    HEALTHY: 2,
    UNKNOWN: 3,
  };

  return Array.from(latestMap.values())
    .map(({ row }) => ({
      suburb: row.suburb,
      ward: row.ward,
      fetched_at: row.fetched_at,
      health: row.health,
      current_reports: row.current_reports,
    }))
    .sort((a, b) => {
      const diff = order[a.health] - order[b.health];
      if (diff !== 0) return diff;
      return a.suburb.localeCompare(b.suburb);
    });
}

export function filterNotes(
  notes: NoteRow[],
  wardFilter: WardFilter,
  suburbFilter: string,
  timeRange: TimeRange,
  supplyOnly: boolean,
  now: Date = new Date()
): NoteRow[] {
  return notes.filter((n) => {
    if (!matchesWard(n.ward, wardFilter)) return false;
    if (suburbFilter !== 'all' && n.suburb !== suburbFilter) return false;
    if (supplyOnly && n.supply_issue !== 1) return false;
    const dt = parseIsoTimestamp(n.created);
    if (!dt) return false;
    if (!isWithinTimeRange(dt, timeRange, now)) return false;
    return true;
  });
}

function normalizeNoteBody(body: string): string {
  return body.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function deduplicateNotes(notes: NoteRow[]): DeduplicatedNote[] {
  const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
  const bucketsByBody = new Map<string, DeduplicatedNote[]>();

  for (const n of notes) {
    const normBody = normalizeNoteBody(n.body);
    const dt = parseIsoTimestamp(n.created);
    const ms = dt ? dt.getTime() : null;

    const candidates = bucketsByBody.get(normBody) ?? [];
    let match = candidates.find((existing) => {
      if (ms === null) return existing.created === n.created;
      const exDt = parseIsoTimestamp(existing.created);
      if (!exDt) return false;
      return Math.abs(exDt.getTime() - ms) <= SIX_HOURS_MS;
    });

    if (!match) {
      match = {
        key: `${n.created}::${normBody}`,
        suburbs: n.suburb ? [n.suburb] : [],
        wards: n.ward ? [n.ward] : [],
        created: n.created,
        last_active: n.last_active,
        body: n.body,
        streets: [...n.streets],
        infrastructure: [...n.infrastructure],
        supply_issue: n.supply_issue,
        source_type: n.source_type,
      };
      candidates.push(match);
      bucketsByBody.set(normBody, candidates);
    } else {
      if (n.suburb && !match.suburbs.includes(n.suburb)) {
        match.suburbs.push(n.suburb);
      }
      if (n.ward && !match.wards.includes(n.ward)) {
        match.wards.push(n.ward);
      }
      for (const s of n.streets) {
        if (!match.streets.includes(s)) match.streets.push(s);
      }
      for (const inf of n.infrastructure) {
        if (!match.infrastructure.includes(inf)) match.infrastructure.push(inf);
      }
      if (n.supply_issue === 1) match.supply_issue = 1;
      if (n.source_type === 'official_mention') match.source_type = 'official_mention';
    }
  }

  return Array.from(bucketsByBody.values())
    .flat()
    .sort((a, b) => {
      const ta = parseIsoTimestamp(a.created)?.getTime() ?? 0;
      const tb = parseIsoTimestamp(b.created)?.getTime() ?? 0;
      return tb - ta;
    });
}

export function computeSummaryStats(
  notes: NoteRow[],
  runs: RunRow[],
  wardFilter: WardFilter,
  suburbFilter: string,
  timeRange: TimeRange,
  supplyOnly: boolean,
  now: Date = new Date()
): SummaryStats {
  const matchingNotes = filterNotes(notes, wardFilter, suburbFilter, timeRange, supplyOnly, now);
  const matchingDeduped = deduplicateNotes(matchingNotes);

  // Supply-related count in the period (deduplicated) even if supplyOnly is toggled OFF
  const supplyNotesAll = filterNotes(notes, wardFilter, suburbFilter, timeRange, true, now);
  const supplyDeduped = deduplicateNotes(supplyNotesAll);

  const suburbSet = new Set<string>();
  for (const n of matchingNotes) {
    if (n.suburb) suburbSet.add(n.suburb);
  }

  const statuses = getLatestSuburbStatuses(runs, wardFilter, suburbFilter);
  const degradedOrCriticalCount = statuses.filter(
    (s) => s.health === 'DEGRADED' || s.health === 'CRITICAL'
  ).length;

  const officialMentionCount = matchingDeduped.filter(
    (n) => n.source_type === 'official_mention'
  ).length;
  const officialMentionShare =
    matchingDeduped.length > 0
      ? Math.round((officialMentionCount / matchingDeduped.length) * 100)
      : null;

  return {
    matchingNotesCount: matchingDeduped.length,
    supplyNotesCount: supplyDeduped.length,
    suburbsWithNotesCount: suburbSet.size,
    degradedOrCriticalCount,
    totalTrackedSuburbs: statuses.length,
    officialMentionCount,
    officialMentionShare,
  };
}

export function computeMostAffectedSuburbs(
  notes: NoteRow[],
  wardFilter: WardFilter,
  timeRange: TimeRange,
  supplyOnly: boolean,
  now: Date = new Date()
): SuburbCount[] {
  // Per-suburb counts count a shared note for EACH suburb (no cross-suburb deduplication).
  // We still deduplicate identical (created + body) within the same suburb as a safety guard.
  const wardFiltered = filterNotes(notes, wardFilter, 'all', timeRange, supplyOnly, now);
  const bySuburb = new Map<
    string,
    { ward: string; seenKeys: Set<string>; count: number; officialCount: number }
  >();

  for (const n of wardFiltered) {
    if (!n.suburb) continue;
    const dt = parseIsoTimestamp(n.created);
    const dayKey = dt ? getDayKeyJHB(dt) : n.created;
    const key = `${dayKey}::${normalizeNoteBody(n.body)}`;
    let entry = bySuburb.get(n.suburb);
    if (!entry) {
      entry = { ward: n.ward, seenKeys: new Set(), count: 0, officialCount: 0 };
      bySuburb.set(n.suburb, entry);
    }
    if (entry.seenKeys.has(key)) continue;
    entry.seenKeys.add(key);
    entry.count += 1;
    if (n.source_type === 'official_mention') entry.officialCount += 1;
  }

  return Array.from(bySuburb.entries())
    .map(([suburb, data]) => ({
      suburb,
      ward: data.ward,
      count: data.count,
      officialCount: data.officialCount,
    }))
    .sort((a, b) => b.count - a.count || a.suburb.localeCompare(b.suburb));
}

export function computeTrendData(
  dedupedNotes: DeduplicatedNote[],
  granularity: TrendGranularity
): TrendPoint[] {
  if (dedupedNotes.length === 0) return [];

  const buckets = new Map<string, { count: number; officialCount: number }>();

  for (const n of dedupedNotes) {
    const dt = parseIsoTimestamp(n.created);
    if (!dt) continue;
    const key =
      granularity === 'daily'
        ? getDayKeyJHB(dt)
        : granularity === 'weekly'
          ? getISOWeekKeyJHB(dt)
          : getMonthKeyJHB(dt);
    const cur = buckets.get(key) ?? { count: 0, officialCount: 0 };
    cur.count += 1;
    if (n.source_type === 'official_mention') cur.officialCount += 1;
    buckets.set(key, cur);
  }

  const sortedKeys = Array.from(buckets.keys()).sort();
  if (sortedKeys.length === 0) return [];

  const allKeys =
    granularity === 'daily'
      ? enumerateDaysBetween(sortedKeys[0], sortedKeys[sortedKeys.length - 1])
      : granularity === 'weekly'
        ? enumerateISOWeeksBetween(sortedKeys[0], sortedKeys[sortedKeys.length - 1])
        : enumerateMonthsBetween(sortedKeys[0], sortedKeys[sortedKeys.length - 1]);

  return allKeys.map((key) => {
    const data = buckets.get(key) ?? { count: 0, officialCount: 0 };
    return {
      key,
      label:
        granularity === 'daily'
          ? formatDayShortLabel(key)
          : granularity === 'weekly'
            ? formatISOWeekShortLabel(key)
            : formatMonthShortLabel(key),
      fullLabel:
        granularity === 'daily'
          ? formatDayFullLabel(key)
          : granularity === 'weekly'
            ? formatISOWeekFullLabel(key)
            : formatMonthFullLabel(key),
      count: data.count,
      officialCount: data.officialCount,
    };
  });
}

export function computeRecurringHotspots(
  notes: NoteRow[],
  runs: RunRow[],
  wardFilter: WardFilter,
  now: Date = new Date()
): HotspotSuburb[] {
  const last4Weeks = getLast4ISOWeeks(now);
  const weekSet = new Set(last4Weeks);

  const statuses = getLatestSuburbStatuses(runs, wardFilter, 'all');
  const healthBySuburb = new Map<string, HealthState>();
  for (const s of statuses) {
    healthBySuburb.set(s.suburb, s.health);
  }

  // Group supply_issue = 1 notes by suburb -> weekKey -> unique (created + body)
  const suburbMap = new Map<
    string,
    { ward: string; seenKeys: Set<string>; weekCounts: Map<string, number> }
  >();

  for (const n of notes) {
    if (n.supply_issue !== 1) continue;
    if (!matchesWard(n.ward, wardFilter)) continue;
    if (!n.suburb) continue;
    const dt = parseIsoTimestamp(n.created);
    if (!dt) continue;
    const wk = getISOWeekKeyJHB(dt);
    if (!weekSet.has(wk)) continue;

    let entry = suburbMap.get(n.suburb);
    if (!entry) {
      entry = { ward: n.ward, seenKeys: new Set(), weekCounts: new Map() };
      suburbMap.set(n.suburb, entry);
    }
    const noteKey = `${n.created}::${n.body}`;
    if (entry.seenKeys.has(noteKey)) continue;
    entry.seenKeys.add(noteKey);

    entry.weekCounts.set(wk, (entry.weekCounts.get(wk) ?? 0) + 1);
  }

  const results: HotspotSuburb[] = [];

  for (const [suburb, entry] of suburbMap.entries()) {
    const weeklySeries = last4Weeks.map((wk) => ({
      weekKey: wk,
      weekLabel: formatISOWeekShortLabel(wk),
      count: entry.weekCounts.get(wk) ?? 0,
    }));
    const weeksActive = weeklySeries.filter((w) => w.count > 0).length;
    if (weeksActive >= 3) {
      const totalNotes = weeklySeries.reduce((sum, w) => sum + w.count, 0);
      results.push({
        suburb,
        ward: entry.ward,
        weeksActive,
        totalNotes,
        weeklySeries,
        latestHealth: healthBySuburb.get(suburb) ?? 'UNKNOWN',
      });
    }
  }

  return results.sort(
    (a, b) =>
      b.weeksActive - a.weeksActive ||
      b.totalNotes - a.totalNotes ||
      a.suburb.localeCompare(b.suburb)
  );
}

export function computeTopMentions(
  dedupedNotes: DeduplicatedNote[],
  field: 'streets' | 'infrastructure',
  limit: number = 10
): MentionCount[] {
  const counts = new Map<string, number>();

  for (const n of dedupedNotes) {
    const uniqueInNote = new Set(n[field]);
    for (const item of uniqueInNote) {
      counts.set(item, (counts.get(item) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function formatWardLabel(ward: string): string {
  if (ward.includes('/')) {
    return `Wards ${ward.replace('/', ' & ')}`;
  }
  return `Ward ${ward}`;
}

export type OutageUtilityType = 'Water' | 'Electricity' | 'Water & Electricity';

export function getOutageUtilityType(body: string): OutageUtilityType {
  const lower = body.toLowerCase();
  const hasWater =
    /\b(water|pipe|burst|leak|reservoir|valve|hydrant|pressure|johannesburg water|joburg water|jw|rand water|sewer|tap|supply)\b/.test(
      lower
    );
  const hasElectricity =
    /\b(electric|electricity|power|city power|substation|transformer|outage|load\s?shedding|load\s?reduction|trip|cable|blackout|eskom)\b/.test(
      lower
    );
  if (hasWater && hasElectricity) return 'Water & Electricity';
  if (hasElectricity) return 'Electricity';
  return 'Water';
}

export function isOfficialCojOutageNote(note: Pick<DeduplicatedNote, 'source_type' | 'body' | 'supply_issue'>): boolean {
  if (note.source_type === 'official_mention') return true;
  const lower = note.body.toLowerCase();
  const mentionsOfficialEntity =
    /\b(city of johannesburg|coj|johannesburg water|joburg water|city power|rand water|planned maintenance|maintenance shutdown|system update|outage notice|official notice)\b/.test(
      lower
    );
  const mentionsOutageOrFault =
    note.supply_issue === 1 ||
    /\b(outage|shutdown|maintenance|no water|no power|electricity|fault|reservoir|pressure|burst|substation|transformer)\b/.test(
      lower
    );
  return mentionsOfficialEntity && mentionsOutageOrFault;
}

export function filterOfficialOutageAlerts(
  allNotes: NoteRow[],
  wardFilter: WardFilter,
  suburbFilter: string,
  daysLimit: number | null,
  now: Date = new Date()
): DeduplicatedNote[] {
  const withinWindow = allNotes.filter((n) => {
    const dt = parseIsoTimestamp(n.created);
    if (!dt) return false;
    if (daysLimit !== null && dt.getTime() < now.getTime() - daysLimit * 86400000) {
      return false;
    }
    return true;
  });

  const dedupedOfficial = deduplicateNotes(withinWindow).filter((note) =>
    isOfficialCojOutageNote(note)
  );

  return dedupedOfficial.filter((note) => {
    if (wardFilter !== 'all') {
      const matchesW = note.wards.some((w) => matchesWard(w, wardFilter));
      if (!matchesW) return false;
    }
    if (suburbFilter !== 'all') {
      const lowerSuburb = suburbFilter.toLowerCase();
      const matchesSuburb =
        note.suburbs.includes(suburbFilter) || note.body.toLowerCase().includes(lowerSuburb);
      if (!matchesSuburb) return false;
    }
    return true;
  });
}

