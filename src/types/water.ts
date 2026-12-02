export type WardFilter = 'all' | '54' | '55';
export type TimeRange = '1d' | '7d' | 'this_month' | '30d' | '3m' | '6m' | '1y' | 'all';
export type TrendGranularity = 'daily' | 'weekly' | 'monthly';
export type HealthState = 'HEALTHY' | 'DEGRADED' | 'CRITICAL' | 'UNKNOWN';
export type SourceType = 'official_mention' | 'other';

export interface NoteRow {
  suburb: string;
  ward: string;
  created: string;
  last_active: string;
  body: string;
  streets: string[];
  infrastructure: string[];
  supply_issue: 0 | 1;
  source_type: SourceType;
}

export interface DeduplicatedNote {
  key: string;
  suburbs: string[];
  wards: string[];
  created: string;
  last_active: string;
  body: string;
  streets: string[];
  infrastructure: string[];
  supply_issue: 0 | 1;
  source_type: SourceType;
}

export interface RunRow {
  suburb: string;
  ward: string;
  fetched_at: string;
  health: HealthState;
  current_reports: number | null;
}

export interface SuburbStatus {
  suburb: string;
  ward: string;
  fetched_at: string;
  health: HealthState;
  current_reports: number | null;
}

export interface SuburbCount {
  suburb: string;
  ward: string;
  count: number;
  officialCount: number;
}

export interface TrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  count: number;
  officialCount: number;
}

export interface HotspotSuburb {
  suburb: string;
  ward: string;
  weeksActive: number;
  totalNotes: number;
  weeklySeries: {
    weekKey: string;
    weekLabel: string;
    count: number;
  }[];
  latestHealth: HealthState;
}

export interface MentionCount {
  name: string;
  count: number;
}

export interface SummaryStats {
  matchingNotesCount: number;
  supplyNotesCount: number;
  suburbsWithNotesCount: number;
  degradedOrCriticalCount: number;
  totalTrackedSuburbs: number;
  officialMentionCount: number;
  officialMentionShare: number | null;
}
