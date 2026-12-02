import Papa from 'papaparse';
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

function splitPipeList(raw) {
  if (!raw) return [];
  return String(raw)
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeHealth(raw) {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (upper === 'HEALTHY' || upper === 'DEGRADED' || upper === 'CRITICAL' || upper === 'UNKNOWN') {
    return upper;
  }
  return 'UNKNOWN';
}

function normalizeSourceType(raw) {
  return String(raw ?? '').trim() === 'official_mention' ? 'official_mention' : 'other';
}

export function parseNotesCsv(csvText) {
  const result = Papa.parse(csvText, {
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
      suburb: String(row.suburb ?? '').trim(),
      ward: String(row.ward ?? '').trim(),
      created: String(row.created ?? '').trim(),
      last_active: String(row.last_active ?? '').trim(),
      body: String(row.body ?? '').trim(),
      streets: splitPipeList(row.streets),
      infrastructure: splitPipeList(row.infrastructure),
      supply_issue: Number(row.supply_issue) === 1 ? 1 : 0,
      source_type: normalizeSourceType(row.source_type),
    }));
}

export function parseRunsCsv(csvText) {
  const result = Papa.parse(csvText, {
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
      const rawReports = String(row.current_reports ?? '').trim();
      const parsedReports = rawReports === '' ? null : Number(rawReports);
      return {
        suburb: String(row.suburb ?? '').trim(),
        ward: String(row.ward ?? '').trim(),
        fetched_at: String(row.fetched_at ?? '').trim(),
        health: normalizeHealth(row.health),
        current_reports:
          parsedReports !== null && !Number.isNaN(parsedReports) ? parsedReports : null,
      };
    });
}

export function matchesWard(itemWard, wardFilter) {
  if (wardFilter === 'all') return true;
  const parts = String(itemWard ?? '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.includes(wardFilter);
}

export function getSuburbOptions(notes, runs, wardFilter) {
  const set = new Set();
  for (const r of runs) {
    if (r.suburb && matchesWard(r.ward, wardFilter)) set.add(r.suburb);
  }
  for (const n of notes) {
    if (n.suburb && matchesWard(n.ward, wardFilter)) set.add(n.suburb);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getLatestDataTimestamp(runs) {
  let latestMs = -Infinity;
  let latestStr = null;
  for (const r of runs) {
    const dt = parseIsoTimestamp(r.fetched_at);
    if (dt && dt.getTime() > latestMs) {
      latestMs = dt.getTime();
      latestStr = r.fetched_at;
    }
  }
  return latestStr;
}

export function getLatestSuburbStatuses(runs, wardFilter, suburbFilter) {
  const latestMap = new Map();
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

  const order = {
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
      const diff = (order[a.health] ?? 3) - (order[b.health] ?? 3);
      if (diff !== 0) return diff;
      return a.suburb.localeCompare(b.suburb);
    });
}

export function filterNotes(notes, wardFilter, suburbFilter, timeRange, supplyOnly, now = new Date()) {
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

export function deduplicateNotes(notes) {
  const map = new Map();

  for (const n of notes) {
    const key = `${n.created}::${n.body}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        suburbs: n.suburb ? [n.suburb] : [],
        wards: n.ward ? [n.ward] : [],
        created: n.created,
        last_active: n.last_active,
        body: n.body,
        streets: [...n.streets],
        infrastructure: [...n.infrastructure],
        supply_issue: n.supply_issue,
        source_type: n.source_type,
      });
    } else {
      if (n.suburb && !existing.suburbs.includes(n.suburb)) existing.suburbs.push(n.suburb);
      if (n.ward && !existing.wards.includes(n.ward)) existing.wards.push(n.ward);
      for (const s of n.streets) {
        if (!existing.streets.includes(s)) existing.streets.push(s);
      }
      for (const inf of n.infrastructure) {
        if (!existing.infrastructure.includes(inf)) existing.infrastructure.push(inf);
      }
      if (n.supply_issue === 1) existing.supply_issue = 1;
      if (n.source_type === 'official_mention') existing.source_type = 'official_mention';
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const ta = parseIsoTimestamp(a.created)?.getTime() ?? 0;
    const tb = parseIsoTimestamp(b.created)?.getTime() ?? 0;
    return tb - ta;
  });
}

export function computeSummaryStats(
  notes,
  runs,
  wardFilter,
  suburbFilter,
  timeRange,
  supplyOnly,
  now = new Date()
) {
  const matchingNotes = filterNotes(notes, wardFilter, suburbFilter, timeRange, supplyOnly, now);
  const matchingDeduped = deduplicateNotes(matchingNotes);

  const supplyNotesAll = filterNotes(notes, wardFilter, suburbFilter, timeRange, true, now);
  const supplyDeduped = deduplicateNotes(supplyNotesAll);

  const suburbSet = new Set();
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
  notes,
  wardFilter,
  timeRange,
  supplyOnly,
  now = new Date()
) {
  const wardFiltered = filterNotes(notes, wardFilter, 'all', timeRange, supplyOnly, now);
  const bySuburb = new Map();

  for (const n of wardFiltered) {
    if (!n.suburb) continue;
    const key = `${n.created}::${n.body}`;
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

export function computeTrendData(dedupedNotes, granularity) {
  if (dedupedNotes.length === 0) return [];

  const buckets = new Map();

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

export function computeRecurringHotspots(notes, runs, wardFilter, now = new Date()) {
  const last4Weeks = getLast4ISOWeeks(now);
  const weekSet = new Set(last4Weeks);

  const statuses = getLatestSuburbStatuses(runs, wardFilter, 'all');
  const healthBySuburb = new Map();
  for (const s of statuses) {
    healthBySuburb.set(s.suburb, s.health);
  }

  const suburbMap = new Map();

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

  const results = [];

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

export function computeTopMentions(dedupedNotes, field, limit = 10) {
  const counts = new Map();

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

export function formatWardLabel(ward) {
  if (String(ward).includes('/')) {
    return `Wards ${String(ward).replace('/', ' & ')}`;
  }
  return `Ward ${ward}`;
}
