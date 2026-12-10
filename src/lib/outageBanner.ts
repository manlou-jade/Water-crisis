import { supabase } from './supabase';
import type { NoteRow, RunRow } from '../types/water';
import { getLatestSuburbStatuses } from '../utils/analytics';
import { JHB_TIMEZONE, parseIsoTimestamp } from '../utils/time';

export type ManualOutageStatus =
  | 'active_water'
  | 'active_electricity'
  | 'both_out'
  | 'cleared';

export type OutageUtilityIssueType = 'Water' | 'Electricity' | 'Both';

export interface OutageOverrideRecord {
  suburb: string;
  ward: string;
  status: ManualOutageStatus;
  message: string;
  updated_at: string;
  updated_by: string | null;
}

export interface BannerOutageItem {
  suburb: string;
  ward: string;
  wardCode: string;
  issueType: OutageUtilityIssueType;
  status: Exclude<ManualOutageStatus, 'cleared'>;
  message: string;
  updatedAt: string;
  updatedBy: string | null;
  source: 'admin' | 'sepush';
}

export interface SuburbManagedState {
  suburb: string;
  ward: string;
  wardCode: string;
  apiHealth: string;
  apiFetchedAt: string | null;
  apiCurrentReports: number | null;
  apiActive: boolean;
  apiIssueType: OutageUtilityIssueType;
  apiMessage: string;
  override: OutageOverrideRecord | null;
  overrideActive: boolean;
  effectiveSource: 'admin' | 'sepush' | 'none';
  effectiveStatus: ManualOutageStatus;
  effectiveMessage: string;
  effectiveUpdatedAt: string | null;
}

export interface SuburbCatalogEntry {
  suburb: string;
  ward: string;
}

export const CORE_WARD_SUBURBS: SuburbCatalogEntry[] = [
  { suburb: 'Alan Manor', ward: '54' },
  { suburb: 'Booysens', ward: '54' },
  { suburb: 'Booysens Reserve', ward: '54' },
  { suburb: 'Crown Gardens', ward: '54' },
  { suburb: 'Evans Park', ward: '54' },
  { suburb: 'Kibler Park', ward: '54' },
  { suburb: 'Mondeor', ward: '54' },
  { suburb: 'Ormonde', ward: '54' },
  { suburb: 'Ridgeway', ward: '54' },
  { suburb: 'Suideroord', ward: '54' },
  { suburb: 'Theta', ward: '54' },
  { suburb: 'Winchester Hills', ward: '54/55' },
  { suburb: 'Xavier Reef', ward: '54/55' },
  { suburb: 'Bellavista', ward: '55' },
  { suburb: 'Chrisville', ward: '55' },
  { suburb: 'Forest Hill', ward: '55' },
  { suburb: 'Gillview', ward: '55' },
  { suburb: 'Haddon', ward: '55' },
  { suburb: 'Kenilworth', ward: '55' },
  { suburb: 'Lindberg Park', ward: '55' },
  { suburb: 'Robertsham', ward: '55' },
  { suburb: 'Towerby', ward: '55' },
  { suburb: 'Turf Club', ward: '55' },
  { suburb: 'Turffontein', ward: '55' },
  { suburb: 'West Turffontein', ward: '55' },
];

export const WARD_124_SUBURBS: SuburbCatalogEntry[] = [
  { suburb: 'Bassonia', ward: '124' },
  { suburb: 'La Rochelle', ward: '124' },
  { suburb: 'Linmeyer', ward: '124' },
  { suburb: 'Oakdene', ward: '124' },
  { suburb: 'Regents Park', ward: '124' },
  { suburb: 'Rosettenville', ward: '124' },
  { suburb: 'South Hills', ward: '124' },
  { suburb: 'The Hill', ward: '124' },
  { suburb: 'Townsview', ward: '124' },
];

const OVERRIDES_STORAGE_KEY = 'water_watch_outage_overrides_v1';
const WARD_124_STORAGE_KEY = 'water_watch_ward124_enabled_v1';

export const OUTAGE_OVERRIDES_SETUP_SQL = `-- Run once in Supabase SQL Editor to sync Admin banner overrides across all visitors
create table if not exists public.outage_banner_overrides (
  suburb text primary key,
  ward text not null default '54',
  status text not null check (status in ('active_water', 'active_electricity', 'both_out', 'cleared')),
  message text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.outage_banner_overrides enable row level security;

drop policy if exists "Public can read outage banner overrides" on public.outage_banner_overrides;
create policy "Public can read outage banner overrides"
  on public.outage_banner_overrides for select
  to anon, authenticated
  using (true);

drop policy if exists "Authenticated committee members can write outage banner overrides" on public.outage_banner_overrides;
create policy "Authenticated committee members can write outage banner overrides"
  on public.outage_banner_overrides for all
  to authenticated
  using (exists (select 1 from public.members m where m.user_id = auth.uid() and m.active = true))
  with check (exists (select 1 from public.members m where m.user_id = auth.uid() and m.active = true));

grant select on public.outage_banner_overrides to anon, authenticated;
grant insert, update, delete on public.outage_banner_overrides to authenticated;`;

export function formatWardCompact(ward: string): string {
  const parts = String(ward ?? '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return 'W54/55';
  if (parts.length === 1) return `W${parts[0]}`;
  return `W${parts.join('/')}`;
}

export function isAllowedBannerWard(ward: string, ward124Enabled: boolean): boolean {
  const parts = String(ward ?? '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.some((p) => p === '54' || p === '55')) return true;
  if (ward124Enabled && parts.includes('124')) return true;
  return false;
}

export function formatBannerTimeSAST(isoString: string | null | undefined): string {
  if (!isoString) return 'Just now';
  const dt = parseIsoTimestamp(isoString);
  if (!dt) return isoString;

  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: JHB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const isToday = dateFmt.format(dt) === dateFmt.format(now);

  const timeStr = new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);

  if (isToday) {
    return `${timeStr} SAST`;
  }

  const dayMonthStr = new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
  }).format(dt);

  return `${dayMonthStr}, ${timeStr} SAST`;
}

export function mapUtilityToStatus(
  utility: OutageUtilityIssueType
): Exclude<ManualOutageStatus, 'cleared'> {
  if (utility === 'Electricity') return 'active_electricity';
  if (utility === 'Both') return 'both_out';
  return 'active_water';
}

export function mapStatusToUtility(
  status: Exclude<ManualOutageStatus, 'cleared'>
): OutageUtilityIssueType {
  if (status === 'active_electricity') return 'Electricity';
  if (status === 'both_out') return 'Both';
  return 'Water';
}

export function summarizeNoteToOneLine(body: string | null | undefined, fallback: string): string {
  const raw = String(body ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return fallback;

  const firstSentence = raw.split(/(?<=[.!?])\s+/)[0] ?? raw;
  const candidate = firstSentence.length >= 24 ? firstSentence : raw;
  if (candidate.length <= 92) return candidate;
  return `${candidate.slice(0, 89).trimEnd()}...`;
}

export function loadLocalOverrides(): Record<string, OutageOverrideRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OutageOverrideRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalOverrides(map: Record<string, OutageOverrideRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadWard124Enabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(WARD_124_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveWard124Enabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WARD_124_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota issues
  }
}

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

export async function fetchOutageOverrides(): Promise<{
  overrides: Record<string, OutageOverrideRecord>;
  supabaseAvailable: boolean;
  error: string | null;
}> {
  const localMap = loadLocalOverrides();

  try {
    const { data, error } = await supabase.from('outage_banner_overrides').select('*');
    if (error) {
      if (isMissingTableError(error)) {
        return { overrides: localMap, supabaseAvailable: false, error: null };
      }
      return {
        overrides: localMap,
        supabaseAvailable: false,
        error: error.message || 'Could not load remote overrides.',
      };
    }

    const remoteMap: Record<string, OutageOverrideRecord> = {};
    for (const row of (data as OutageOverrideRecord[] | null) ?? []) {
      if (row && row.suburb) {
        remoteMap[row.suburb] = row;
      }
    }

    // Merge remote with any newer local override so unsynced local changes aren't lost
    const merged: Record<string, OutageOverrideRecord> = { ...remoteMap };
    for (const [suburb, localRec] of Object.entries(localMap)) {
      const remoteRec = merged[suburb];
      const localMs = parseIsoTimestamp(localRec.updated_at)?.getTime() ?? 0;
      const remoteMs = remoteRec ? parseIsoTimestamp(remoteRec.updated_at)?.getTime() ?? 0 : -1;
      if (!remoteRec || localMs > remoteMs) {
        merged[suburb] = localRec;
      }
    }

    saveLocalOverrides(merged);
    return { overrides: merged, supabaseAvailable: true, error: null };
  } catch {
    return { overrides: localMap, supabaseAvailable: false, error: null };
  }
}

export async function persistOutageOverride(record: OutageOverrideRecord): Promise<{
  syncedToSupabase: boolean;
  needsTableSetup: boolean;
  error: string | null;
}> {
  const current = loadLocalOverrides();
  const next = { ...current, [record.suburb]: record };
  saveLocalOverrides(next);

  try {
    const { error } = await supabase
      .from('outage_banner_overrides')
      .upsert(record, { onConflict: 'suburb' });

    if (error) {
      if (isMissingTableError(error)) {
        return { syncedToSupabase: false, needsTableSetup: true, error: null };
      }
      return {
        syncedToSupabase: false,
        needsTableSetup: false,
        error: error.message || 'Saved locally, but remote sync failed.',
      };
    }
    return { syncedToSupabase: true, needsTableSetup: false, error: null };
  } catch (err) {
    return {
      syncedToSupabase: false,
      needsTableSetup: false,
      error: err instanceof Error ? err.message : 'Saved locally, remote sync unavailable.',
    };
  }
}

export async function removeOutageOverride(suburb: string): Promise<{
  syncedToSupabase: boolean;
  needsTableSetup: boolean;
  error: string | null;
}> {
  const current = loadLocalOverrides();
  const next = { ...current };
  delete next[suburb];
  saveLocalOverrides(next);

  try {
    const { error } = await supabase
      .from('outage_banner_overrides')
      .delete()
      .eq('suburb', suburb);

    if (error) {
      if (isMissingTableError(error)) {
        return { syncedToSupabase: false, needsTableSetup: true, error: null };
      }
      return {
        syncedToSupabase: false,
        needsTableSetup: false,
        error: error.message || 'Removed locally, but remote delete failed.',
      };
    }
    return { syncedToSupabase: true, needsTableSetup: false, error: null };
  } catch (err) {
    return {
      syncedToSupabase: false,
      needsTableSetup: false,
      error: err instanceof Error ? err.message : 'Removed locally, remote sync unavailable.',
    };
  }
}

function detectSePushIssueType(note: NoteRow | undefined): OutageUtilityIssueType {
  if (!note) return 'Water';
  const lower = note.body.toLowerCase();
  const hasExplicitPower =
    /\b(electric|electricity|city power|substation|transformer|load\s?shedding|load\s?reduction|cable|blackout|eskom|power\s+(?:out|outage|trip|tripped|failure|supply))\b/.test(
      lower
    );
  const hasExplicitWater =
    note.supply_issue === 1 ||
    Boolean(note.infrastructure.length) ||
    /\b(water|pipe|burst|leak|reservoir|valve|hydrant|pressure|johannesburg water|joburg water|jw|rand water|sewer|tap|supply|tanker)\b/.test(
      lower
    );

  if (hasExplicitPower && hasExplicitWater) return 'Both';
  if (hasExplicitPower) return 'Electricity';
  return 'Water';
}

function isQuestionOnlyNote(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed.endsWith('?')) return false;
  return /^(is |are |which |anyone |does |do |has |have |can )/i.test(trimmed);
}

function isResolutionNote(body: string): boolean {
  const lower = body.toLowerCase();
  return /\b(restored|returned to normal|back on|supplying fairly|normal pressure|repaired)\b/.test(
    lower
  );
}

function isActiveOutageNote(note: NoteRow): boolean {
  const body = note.body.trim();
  if (!body || isQuestionOnlyNote(body) || isResolutionNote(body)) return false;
  const lower = body.toLowerCase();
  const mentionsOutage =
    /\b(no water|water is off|water off|low pressure|low water pressure|poor to no|not pumping|absent|declining|ran dry|no supply|burst|throttl|water is low|no power|power is off|outage)\b/.test(
      lower
    );
  return mentionsOutage && (note.supply_issue === 1 || /\b(water is low|no power|power is off)\b/.test(lower));
}

function getNoteTimestampMs(note: NoteRow): number {
  const activeMs = parseIsoTimestamp(note.last_active)?.getTime() ?? 0;
  const createdMs = parseIsoTimestamp(note.created)?.getTime() ?? 0;
  return Math.max(activeMs, createdMs);
}

export function computeBannerOutageStates({
  runs,
  notes,
  overrides,
  ward124Enabled,
  nowMs = Date.now(),
}: {
  runs: RunRow[];
  notes: NoteRow[];
  overrides: Record<string, OutageOverrideRecord>;
  ward124Enabled: boolean;
  nowMs?: number;
}): {
  activeBannerItems: BannerOutageItem[];
  managedSuburbs: SuburbManagedState[];
} {
  const latestStatuses = getLatestSuburbStatuses(runs, 'all', 'all');
  const statusBySuburb = new Map(latestStatuses.map((s) => [s.suburb, s]));

  const RECENT_OUTAGE_WINDOW_MS = 26 * 3600 * 1000;

  // Pick best recent note per suburb: prefer active affirmative outage statements over questions/older chatter
  const latestNoteBySuburb = new Map<string, { ms: number; isActive: boolean; note: NoteRow }>();
  for (const note of notes) {
    if (!note.suburb) continue;
    const ms = getNoteTimestampMs(note);
    if (!ms) continue;
    const isActive =
      nowMs - ms <= RECENT_OUTAGE_WINDOW_MS && isActiveOutageNote(note);
    const existing = latestNoteBySuburb.get(note.suburb);
    if (!existing) {
      latestNoteBySuburb.set(note.suburb, { ms, isActive, note });
    } else if (isActive && !existing.isActive) {
      latestNoteBySuburb.set(note.suburb, { ms, isActive, note });
    } else if (isActive === existing.isActive && ms > existing.ms) {
      latestNoteBySuburb.set(note.suburb, { ms, isActive, note });
    }
  }

  // Build unified catalog of all Wards 54 & 55 suburbs (+ Ward 124 if enabled)
  const catalogMap = new Map<string, SuburbCatalogEntry>();
  for (const item of CORE_WARD_SUBURBS) {
    catalogMap.set(item.suburb, item);
  }
  if (ward124Enabled) {
    for (const item of WARD_124_SUBURBS) {
      catalogMap.set(item.suburb, item);
    }
  }
  for (const s of latestStatuses) {
    if (!catalogMap.has(s.suburb) && isAllowedBannerWard(s.ward, ward124Enabled)) {
      catalogMap.set(s.suburb, { suburb: s.suburb, ward: s.ward });
    }
  }
  for (const ov of Object.values(overrides)) {
    if (!catalogMap.has(ov.suburb) && isAllowedBannerWard(ov.ward, ward124Enabled)) {
      catalogMap.set(ov.suburb, { suburb: ov.suburb, ward: ov.ward });
    }
  }

  const managedSuburbs: SuburbManagedState[] = [];
  const activeBannerItems: BannerOutageItem[] = [];

  for (const entry of catalogMap.values()) {
    const runStatus = statusBySuburb.get(entry.suburb);
    const ward = runStatus?.ward || overrides[entry.suburb]?.ward || entry.ward;

    if (!isAllowedBannerWard(ward, ward124Enabled)) {
      continue;
    }

    const wardCode = formatWardCompact(ward);
    const apiHealth = runStatus?.health ?? 'UNKNOWN';
    const apiFetchedAt = runStatus?.fetched_at ?? null;
    const apiFetchedMs = apiFetchedAt ? parseIsoTimestamp(apiFetchedAt)?.getTime() ?? 0 : 0;
    const hasActiveReports =
      runStatus?.current_reports !== null &&
      runStatus?.current_reports !== undefined &&
      runStatus.current_reports > 0;

    const noteEntry = latestNoteBySuburb.get(entry.suburb);
    const hasRecentActiveNote = Boolean(noteEntry?.isActive);
    const apiActive =
      apiHealth === 'DEGRADED' ||
      apiHealth === 'CRITICAL' ||
      hasActiveReports ||
      hasRecentActiveNote;

    const latestNote = noteEntry?.note;
    const latestNoteIso = latestNote
      ? (latestNote.last_active || latestNote.created || null)
      : null;

    const fallbackApiMsg =
      apiHealth === 'CRITICAL'
        ? 'Critical water supply disruption reported'
        : hasActiveReports
          ? `${runStatus!.current_reports} active SePush water ${
              runStatus!.current_reports === 1 ? 'report' : 'reports'
            }`
          : 'Low pressure / no supply reported';

    const apiIssueType: OutageUtilityIssueType = detectSePushIssueType(
      hasRecentActiveNote || apiHealth === 'DEGRADED' || apiHealth === 'CRITICAL'
        ? latestNote
        : undefined
    );

    const apiMessage = apiActive
      ? hasRecentActiveNote || apiHealth === 'DEGRADED' || apiHealth === 'CRITICAL'
        ? summarizeNoteToOneLine(latestNote?.body, fallbackApiMsg)
        : fallbackApiMsg
      : 'No active outage reported by SePush';

    const latestApiSignalMs = Math.max(apiFetchedMs, hasRecentActiveNote && noteEntry ? noteEntry.ms : 0);
    const apiDisplayTimestamp =
      hasRecentActiveNote && noteEntry && noteEntry.ms > apiFetchedMs
        ? latestNoteIso
        : apiFetchedAt ?? latestNoteIso;

    const override = overrides[entry.suburb] ?? null;
    const overrideMs = override ? parseIsoTimestamp(override.updated_at)?.getTime() ?? 0 : -1;

    // Priority rule: Admin manual status overrides always take priority over older
    // automated EskomSePush API data until the next fresh API update arrives.
    const overrideTakesPriority = Boolean(override && overrideMs >= latestApiSignalMs);

    let effectiveSource: 'admin' | 'sepush' | 'none' = 'none';
    let effectiveStatus: ManualOutageStatus = 'cleared';
    let effectiveMessage = '';
    let effectiveUpdatedAt: string | null = null;

    if (overrideTakesPriority && override) {
      effectiveSource = 'admin';
      effectiveStatus = override.status;
      effectiveMessage =
        override.message.trim() ||
        (override.status === 'cleared'
          ? 'Restored / Resolved by Admin'
          : override.status === 'active_electricity'
            ? 'Electricity outage reported by Admin'
            : override.status === 'both_out'
              ? 'Water & electricity outages reported by Admin'
              : 'Water outage / low pressure reported by Admin');
      effectiveUpdatedAt = override.updated_at;
    } else if (apiActive) {
      effectiveSource = 'sepush';
      effectiveStatus = mapUtilityToStatus(apiIssueType);
      effectiveMessage = apiMessage;
      effectiveUpdatedAt = apiDisplayTimestamp;
    }

    managedSuburbs.push({
      suburb: entry.suburb,
      ward,
      wardCode,
      apiHealth,
      apiFetchedAt,
      apiCurrentReports: runStatus?.current_reports ?? null,
      apiActive,
      apiIssueType,
      apiMessage,
      override,
      overrideActive: overrideTakesPriority,
      effectiveSource,
      effectiveStatus,
      effectiveMessage,
      effectiveUpdatedAt,
    });

    if (effectiveStatus !== 'cleared' && effectiveSource !== 'none') {
      activeBannerItems.push({
        suburb: entry.suburb,
        ward,
        wardCode,
        issueType: mapStatusToUtility(effectiveStatus),
        status: effectiveStatus,
        message: effectiveMessage,
        updatedAt: effectiveUpdatedAt ?? new Date().toISOString(),
        updatedBy: effectiveSource === 'admin' ? override?.updated_by ?? null : null,
        source: effectiveSource,
      });
    }
  }

  // Sort active items: Admin manual alerts and Both/Critical first, then newest timestamp, then suburb
  const statusRank: Record<Exclude<ManualOutageStatus, 'cleared'>, number> = {
    both_out: 0,
    active_water: 1,
    active_electricity: 2,
  };
  activeBannerItems.sort((a, b) => {
    if (a.source !== b.source) return a.source === 'admin' ? -1 : 1;
    const rankDiff = statusRank[a.status] - statusRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    const ta = parseIsoTimestamp(a.updatedAt)?.getTime() ?? 0;
    const tb = parseIsoTimestamp(b.updatedAt)?.getTime() ?? 0;
    if (tb !== ta) return tb - ta;
    return a.suburb.localeCompare(b.suburb);
  });

  // Sort managed table: currently active (API or Admin) first, then Ward 54/55/124, then alphabetically
  managedSuburbs.sort((a, b) => {
    const aLive = a.effectiveStatus !== 'cleared' ? 0 : 1;
    const bLive = b.effectiveStatus !== 'cleared' ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    const aApi = a.apiActive ? 0 : 1;
    const bApi = b.apiActive ? 0 : 1;
    if (aApi !== bApi) return aApi - bApi;
    return a.suburb.localeCompare(b.suburb);
  });

  return { activeBannerItems, managedSuburbs };
}
