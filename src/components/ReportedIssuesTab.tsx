import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Papa from 'papaparse';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Skeleton from '@mui/material/Skeleton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import PrivacyTipOutlined from '@mui/icons-material/PrivacyTipOutlined';
import SaveRounded from '@mui/icons-material/SaveRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { formatMemberDisplayName } from '../lib/committeeUtils';
import { exportCsvWithLog } from '../lib/csvExport';
import { supabase } from '../lib/supabase';
import type {
  CommitteeMember,
  IssueEscalation,
  ReportedIssueRow,
} from '../types/committee';
import { formatJHBDateTime, getJHBDateParts, JHB_TIMEZONE } from '../utils/time';
import { IssueEscalationDialog } from './IssueEscalationDialog';

export type { ReportedIssueRow };

interface RowDraft {
  category: string;
  status: string;
  site_visit_datetime: string;
  resolved_at: string;
  committee_notes: string;
}

interface ManualEntryForm {
  report_date: string;
  report_time: string;
  full_name: string;
  address: string;
  contact_no: string;
  ref_no: string;
  meter_no: string;
  details: string;
  category: string;
  status: string;
  committee_notes: string;
}

const CATEGORY_OPTIONS = ['All', 'Water', 'Electricity', 'Both'] as const;
const ISSUE_CATEGORY_CHOICES = ['Water', 'Electricity', 'Both'] as const;
const ISSUE_STATUS_CHOICES = [
  'Reported',
  'Escalated to JW',
  'Site Visit Scheduled',
  'In Progress',
  'Resolved',
] as const;
const STATUS_FILTER_OPTIONS = ['All', ...ISSUE_STATUS_CHOICES] as const;

const RESIDENT_TEMPLATE_PLACEHOLDER = `HELP US TO SERVE YOU BETTER
1️⃣Date: 2026-12-02
2️⃣Time: 08:30
3️⃣Name: Jane Doe
4️⃣Address: 14 Rifle Range Rd, Winchester Hills
5️⃣Contact no.: 082 123 4567
6️⃣Ref no.: JW-2026-88412
7️⃣Meter no.: 40192837
8️⃣Details of issue: No water pressure since yesterday evening`;

interface BadgePalette {
  color: string;
  bg: string;
  border: string;
}

const STATUS_STYLES: Record<string, BadgePalette> = {
  reported: { color: '#0F0F14', bg: '#F5F4F8', border: '#0F0F14' },
  'escalated to jw': { color: '#FFFFFF', bg: '#DC2626', border: '#0F0F14' },
  'site visit scheduled': { color: '#FFFFFF', bg: '#2563EB', border: '#0F0F14' },
  'in progress': { color: '#0F0F14', bg: '#FFD600', border: '#0F0F14' },
  resolved: { color: '#0F0F14', bg: '#BBF7D0', border: '#0F0F14' },
};

const CATEGORY_STYLES: Record<string, BadgePalette> = {
  water: { color: '#FFFFFF', bg: '#2563EB', border: '#0F0F14' },
  electricity: { color: '#0F0F14', bg: '#FFD600', border: '#0F0F14' },
  both: { color: '#FFFFFF', bg: '#6D28D9', border: '#0F0F14' },
};

function parseReportTimestamp(
  reportDate: string | null | undefined,
  reportTime: string | null | undefined
): Date | null {
  if (!reportDate) return null;
  const dateStr = String(reportDate).trim();
  if (!dateStr) return null;

  if (dateStr.includes('T') || dateStr.includes(' ')) {
    const dt = new Date(dateStr);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const timeStr = reportTime ? String(reportTime).trim() : '';
    const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(timeStr);
    if (timeMatch) {
      const hh = timeMatch[1].padStart(2, '0');
      const mm = timeMatch[2].padStart(2, '0');
      const ss = (timeMatch[3] ?? '00').padStart(2, '0');
      const dt = new Date(`${dateStr}T${hh}:${mm}:${ss}+02:00`);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
    const dt = new Date(`${dateStr}T00:00:00+02:00`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const dt = new Date(dateStr);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function parseTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const str = String(value).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const dt = new Date(`${str}T00:00:00+02:00`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function getCalendarDaysSince(date: Date, referenceDate: Date = new Date()): number {
  const from = getJHBDateParts(date);
  const to = getJHBDateParts(referenceDate);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86400000));
}

function formatDurationMs(ms: number | null): string {
  if (ms === null || ms < 0 || Number.isNaN(ms)) return '—';
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)}m`;
  }
  const totalHours = totalMinutes / 60;
  if (totalHours < 24) {
    const hours = Math.floor(totalHours);
    const mins = totalMinutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = Math.round(totalHours % 24);
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function formatDateDisplay(value: string | null | undefined): string {
  if (!value) return '—';
  const str = String(value).trim();
  if (!str) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const dt = new Date(`${str}T12:00:00+02:00`);
    if (!Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-ZA', {
        timeZone: JHB_TIMEZONE,
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(dt);
    }
  }
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return str;
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

function formatDateTimeDisplay(value: string | null | undefined): string {
  if (!value) return '';
  const dt = parseTimestamp(value);
  if (!dt) return String(value);
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: JHB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
}

function formatTimeDisplay(value: string | null | undefined): string {
  if (!value) return '—';
  const str = String(value).trim();
  if (!str) return '—';
  const match = /^(\d{1,2}:\d{2})/.exec(str);
  return match ? match[1].padStart(5, '0') : str;
}

function toDatetimeLocalJHB(value: string | null | undefined): string {
  if (!value) return '';
  const dt = parseTimestamp(value);
  if (!dt) return '';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JHB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

function fromDatetimeLocalJHB(localStr: string): string | null {
  if (!localStr || !localStr.trim()) return null;
  const trimmed = localStr.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00+02:00`;
  }
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

function getTodayDateJHB(): string {
  const { year, month, day } = getJHBDateParts(new Date());
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getCurrentTimeJHB(): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: JHB_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(new Date());
}

function convertCsvDateToIso(raw: string): string | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  const slashYearFirst = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(str);
  if (slashYearFirst) {
    const [, y, m, d] = slashYearFirst;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const dmyMatch = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(str);
  if (dmyMatch) {
    const part1 = Number(dmyMatch[1]);
    const part2 = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    let day = part1;
    let month = part2;
    if (month > 12 && day <= 12) {
      day = part2;
      month = part1;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: JHB_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(parsed);
  }

  return null;
}

function normalizeHeaderKey(header: string): string {
  return String(header ?? '')
    .replace(/[\u{FE0F}\u{20E3}]/gu, '')
    .replace(/^\s*\d+\s*[.):-]?\s*/, '')
    .trim()
    .toLowerCase()
    .replace(/[:.]+$/, '')
    .replace(/\s+/g, ' ');
}

function pickCsvField(normalizedRow: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = normalizedRow[alias];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function normalizeStatusValue(raw: string | null | undefined): string {
  const clean = String(raw ?? '').trim();
  if (!clean) return 'Reported';
  const match = ISSUE_STATUS_CHOICES.find((s) => s.toLowerCase() === clean.toLowerCase());
  return match ?? clean;
}

function inferCategoryFromDetails(details: string): string {
  const lower = details.toLowerCase();
  const hasWater =
    /\b(water|pipe|burst|leak|reservoir|valve|hydrant|pressure|jw|joburg water|sewer|tap|supply)\b/.test(
      lower
    );
  const hasPower =
    /\b(electric|electricity|power|city power|outage|substation|transformer|trip|cable|prepaid|blackout|pole|streetlight)\b/.test(
      lower
    );
  if (hasWater && hasPower) return 'Both';
  if (hasPower) return 'Electricity';
  return 'Water';
}

function normalizeCategoryValue(raw: string | null | undefined, detailsFallback = ''): string {
  const clean = String(raw ?? '').trim();
  if (!clean) {
    return detailsFallback ? inferCategoryFromDetails(detailsFallback) : 'Water';
  }
  const match = ISSUE_CATEGORY_CHOICES.find((c) => c.toLowerCase() === clean.toLowerCase());
  if (match) return match;
  const lower = clean.toLowerCase();
  if (lower.includes('power') || lower.includes('elec')) return 'Electricity';
  if (lower.includes('both')) return 'Both';
  return 'Water';
}

function buildFallbackRefNo(reportDate: string | null, address: string | null, details: string | null): string {
  const seed = `${reportDate ?? ''}|${address ?? ''}|${details ?? ''}`.toLowerCase().trim();
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const dateCompact = (reportDate ?? getTodayDateJHB()).replace(/-/g, '');
  return `MANUAL-${dateCompact}-${hash.toString(36).toUpperCase().slice(0, 5)}`;
}

function getRowResolutionMs(row: ReportedIssueRow): number | null {
  const start = parseReportTimestamp(row.report_date, row.report_time);
  const end = parseTimestamp(row.resolved_at);
  if (!start || !end) return null;
  const diff = end.getTime() - start.getTime();
  return diff >= 0 ? diff : null;
}

function getDaysTrackingInfo(
  row: ReportedIssueRow,
  effectiveStatus: string,
  now: Date
): {
  primaryText: string;
  secondaryText: string;
  tone: 'resolved' | 'normal' | 'warning' | 'urgent';
  daysOpen: number | null;
} {
  const isResolved = effectiveStatus.trim().toLowerCase() === 'resolved';
  if (isResolved) {
    const resolvedDt = parseTimestamp(row.resolved_at);
    if (!resolvedDt) {
      return {
        primaryText: 'Resolved',
        secondaryText: 'Issue resolved',
        tone: 'resolved',
        daysOpen: null,
      };
    }

    const resMs = getRowResolutionMs(row);
    const resolvedDateLabel = formatDateDisplay(row.resolved_at);
    const secondaryText =
      resMs !== null
        ? `${resolvedDateLabel} · took ${formatDurationMs(resMs)}`
        : `Resolved ${resolvedDateLabel}`;

    return {
      primaryText: 'Resolved',
      secondaryText,
      tone: 'resolved',
      daysOpen: null,
    };
  }

  const reportDt = parseReportTimestamp(row.report_date, row.report_time);
  if (!reportDt) {
    return {
      primaryText: 'Open',
      secondaryText: 'Report date missing',
      tone: 'normal',
      daysOpen: null,
    };
  }

  const daysOpen = getCalendarDaysSince(reportDt, now);
  const primaryText =
    daysOpen === 0 ? 'Reported today' : daysOpen === 1 ? '1 day open' : `${daysOpen} days open`;

  const tone: 'normal' | 'warning' | 'urgent' =
    daysOpen >= 14 ? 'urgent' : daysOpen >= 7 ? 'warning' : 'normal';

  return {
    primaryText,
    secondaryText: daysOpen >= 7 ? 'Needs JW / CP follow-up' : 'Awaiting resolution',
    tone,
    daysOpen,
  };
}

function getRowKey(row: ReportedIssueRow, idx: number): string {
  return String(row.id ?? row.ref_no ?? `row-${idx}`);
}

function deriveInitials(
  residentInitials?: string | null,
  fullName?: string | null
): string | null {
  const existing = String(residentInitials ?? '').trim();
  if (existing) return existing;

  const rawName = String(fullName ?? '').trim();
  if (!rawName) return null;

  const letters = rawName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.replace(/[^a-zA-Z]/g, ''))
    .filter(Boolean)
    .map((part) => part[0].toUpperCase());

  if (letters.length === 0) return null;
  return `${letters.join('.')}.`;
}

function sanitizePublicRow(row: ReportedIssueRow): ReportedIssueRow {
  return {
    id: row.id,
    report_date: row.report_date,
    report_time: row.report_time,
    resident_initials: deriveInitials(row.resident_initials, row.full_name),
    address: row.address,
    ref_no: row.ref_no ?? null,
    category: row.category,
    details: row.details,
    status: row.status,
    site_visit_datetime: row.site_visit_datetime,
    resolved_at: row.resolved_at,
    committee_notes: null,
    full_name: null,
    masked_contact: null,
    contact_no: null,
    masked_meter: null,
    meter_no: null,
  };
}

function parseResidentMessageBlock(rawText: string): Partial<ManualEntryForm> {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed: Partial<ManualEntryForm> = {};
  let capturingDetails = false;
  const detailLines: string[] = [];

  for (const line of lines) {
    if (/^help us to serve you better$/i.test(line)) continue;

    const cleaned = line
      .replace(/[\u{FE0F}\u{20E3}]/gu, '')
      .replace(/^\d+\s*[.):-]?\s*/, '')
      .trim();

    const colonIdx = cleaned.indexOf(':');
    if (colonIdx > 0) {
      const key = cleaned.slice(0, colonIdx).trim().toLowerCase().replace(/\.+$/, '');
      const val = cleaned.slice(colonIdx + 1).trim();

      if (key === 'date' || key === 'report date') {
        capturingDetails = false;
        const iso = convertCsvDateToIso(val);
        if (iso) parsed.report_date = iso;
        continue;
      }
      if (key === 'time' || key === 'report time') {
        capturingDetails = false;
        if (val) parsed.report_time = val;
        continue;
      }
      if (key === 'name' || key === 'full name') {
        capturingDetails = false;
        if (val) parsed.full_name = val;
        continue;
      }
      if (key === 'address') {
        capturingDetails = false;
        if (val) parsed.address = val;
        continue;
      }
      if (key === 'contact no' || key === 'contact' || key === 'phone' || key === 'cell') {
        capturingDetails = false;
        if (val) parsed.contact_no = val;
        continue;
      }
      if (key === 'ref no' || key === 'reference no' || key === 'ref') {
        capturingDetails = false;
        if (val) parsed.ref_no = val;
        continue;
      }
      if (key === 'meter no' || key === 'meter') {
        capturingDetails = false;
        if (val) parsed.meter_no = val;
        continue;
      }
      if (key === 'details of issue' || key === 'details' || key === 'issue' || key === 'issue details') {
        capturingDetails = true;
        if (val) detailLines.push(val);
        continue;
      }
    }

    if (capturingDetails) {
      detailLines.push(line);
    }
  }

  if (detailLines.length > 0) {
    const detailsText = detailLines.join('\n').trim();
    parsed.details = detailsText;
    parsed.category = inferCategoryFromDetails(detailsText);
  }

  return parsed;
}

function downloadCsvTemplate() {
  const headers = [
    'Date',
    'Time',
    'Name',
    'Address',
    'Contact no.',
    'Ref no.',
    'Meter no.',
    'Details of issue',
    'Category',
    'Status',
    'Notes',
  ];
  const sampleRow = [
    getTodayDateJHB(),
    '08:30',
    'Jane Doe',
    '14 Rifle Range Rd, Winchester Hills',
    '082 123 4567',
    'JW-2026-88412',
    '40192837',
    'No water pressure since yesterday evening',
    'Water',
    'Reported',
    'Escalated to councillor log',
  ];
  const csvContent = Papa.unparse([headers, sampleRow]);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'jw_cp_reported_issues_template.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function saveReportedIssueRecords(records: Record<string, string | null>[]) {
  if (records.length === 0) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error('Your admin session has expired. Please sign out and sign in again.');
  }

  const { error: upsertError } = await supabase
    .from('reported_issues')
    .upsert(records, { onConflict: 'ref_no' });

  if (!upsertError) return;

  const msg = upsertError.message || '';
  const code = (upsertError as { code?: string }).code || '';
  if (code === '42501' || /permission denied/i.test(msg)) {
    throw new Error(
      `${msg}. Run the Supabase SQL grant/RLS policy for the "authenticated" role on public.reported_issues.`
    );
  }

  const isMissingConstraint =
    code === '42P10' ||
    /no unique or exclusion constraint matching the on conflict/i.test(msg);

  if (!isMissingConstraint) {
    throw new Error(msg || 'Failed to save reported issues.');
  }

  const refNos = Array.from(
    new Set(records.map((r) => r.ref_no).filter((v): v is string => Boolean(v)))
  );

  const existingRefs = new Set<string>();
  const chunkSize = 100;

  for (let i = 0; i < refNos.length; i += chunkSize) {
    const chunk = refNos.slice(i, i + chunkSize);
    const { data, error: lookupError } = await supabase
      .from('reported_issues')
      .select('ref_no')
      .in('ref_no', chunk);

    if (lookupError) {
      throw new Error(lookupError.message || 'Could not check existing reference numbers.');
    }

    for (const row of data ?? []) {
      if (row && typeof row.ref_no === 'string' && row.ref_no) {
        existingRefs.add(row.ref_no);
      }
    }
  }

  const toUpdate = records.filter((r) => r.ref_no && existingRefs.has(r.ref_no));
  const toInsert = records.filter((r) => !r.ref_no || !existingRefs.has(r.ref_no));

  for (const record of toUpdate) {
    const refNo = record.ref_no;
    if (!refNo) continue;
    const { error: updateError } = await supabase
      .from('reported_issues')
      .update(record)
      .eq('ref_no', refNo);

    if (updateError) {
      throw new Error(updateError.message || `Could not update issue ${refNo}.`);
    }
  }

  for (let i = 0; i < toInsert.length; i += chunkSize) {
    const chunk = toInsert.slice(i, i + chunkSize);
    const { error: insertError } = await supabase
      .from('reported_issues')
      .insert(chunk);

    if (insertError) {
      throw new Error(insertError.message || 'Could not insert new reported issues.');
    }
  }
}

function StatCard({
  title,
  value,
  subtitle,
  Icon,
  iconBg,
  iconColor,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  Icon: typeof AssignmentOutlined;
  iconBg: string;
  iconColor: string;
}) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent
        sx={{
          p: { xs: 2, sm: 2.5 },
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
              {title}
            </Typography>
            <Typography
              variant="h4"
              sx={{
                mt: 1,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                color: 'text.primary',
                fontSize: { xs: '1.5rem', sm: '1.875rem' },
              }}
            >
              {value}
            </Typography>
          </Box>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: 2,
              bgcolor: iconBg,
              color: iconColor,
              border: '2px solid #0F0F14',
              boxShadow: '2px 2px 0px #0F0F14',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon sx={{ fontSize: 22 }} aria-hidden="true" />
          </Box>
        </Box>

        <Typography
          variant="caption"
          sx={{ mt: 1.5, color: 'text.secondary', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
        >
          {subtitle}
        </Typography>
      </CardContent>
    </Card>
  );
}

function PillBadge({ label, palette }: { label: string; palette: BadgePalette }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: 1.25,
        py: 0.35,
        borderRadius: 1.5,
        border: `1.5px solid ${palette.border}`,
        boxShadow: '2px 2px 0px #0F0F14',
        bgcolor: palette.bg,
        color: palette.color,
        fontSize: '0.75rem',
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Box>
  );
}

export function ReportedIssuesTab({
  refreshTrigger = 0,
  member = null,
  isMember = false,
  isAdmin = false,
  onOpenAdminLogin,
  onDataChanged,
}: {
  refreshTrigger?: number;
  member?: CommitteeMember | null;
  isMember?: boolean;
  isAdmin?: boolean;
  onOpenAdminLogin?: () => void;
  onDataChanged?: () => void;
}) {
  const canAccessCommittee = Boolean(isMember);

  const [rows, setRows] = useState<ReportedIssueRow[]>([]);
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [escalations, setEscalations] = useState<IssueEscalation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [entryMode, setEntryMode] = useState<'csv' | 'manual'>('csv');

  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [savingRowKey, setSavingRowKey] = useState<string | null>(null);
  const [savingOwnerKey, setSavingOwnerKey] = useState<string | null>(null);
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { severity: 'success' | 'error'; text: string }>
  >({});

  const [activeEscalationIssue, setActiveEscalationIssue] = useState<ReportedIssueRow | null>(null);
  const [exportLogWarning, setExportLogWarning] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvFeedback, setCsvFeedback] = useState<{
    severity: 'success' | 'error';
    text: string;
  } | null>(null);

  const [rawPasteText, setRawPasteText] = useState('');
  const [manualForm, setManualForm] = useState<ManualEntryForm>(() => ({
    report_date: getTodayDateJHB(),
    report_time: getCurrentTimeJHB(),
    full_name: '',
    address: '',
    contact_no: '',
    ref_no: '',
    meter_no: '',
    details: '',
    category: 'Water',
    status: 'Reported',
    committee_notes: '',
  }));
  const [savingManual, setSavingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{
    severity: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const source = canAccessCommittee ? 'reported_issues' : 'public_reported_issues';
      const issuesPromise = supabase
        .from(source)
        .select('*')
        .order('report_date', { ascending: false });

      if (canAccessCommittee) {
        const membersPromise = isAdmin
          ? supabase.from('members').select('*').order('full_name', { ascending: true })
          : supabase
              .from('members')
              .select('user_id, full_name')
              .eq('active', true)
              .order('full_name', { ascending: true });

        const [issuesRes, membersRes, escalationsRes] = await Promise.all([
          issuesPromise,
          membersPromise,
          supabase
            .from('issue_escalations')
            .select('*')
            .order('escalated_at', { ascending: false }),
        ]);

        if (issuesRes.error) {
          throw new Error(issuesRes.error.message || 'Could not load reported issues.');
        }

        const rawList = Array.isArray(issuesRes.data)
          ? (issuesRes.data as unknown as ReportedIssueRow[])
          : [];
        setRows(rawList);

        if (isAdmin) {
          setMembers((membersRes.data as CommitteeMember[] | null) ?? []);
        } else if (membersRes.error) {
          setMembers(member ? [member] : []);
        } else {
          const minimalMembers = Array.isArray(membersRes.data)
            ? (membersRes.data as Array<{ user_id: string; full_name: string | null }>).map(
                (row): CommitteeMember =>
                  member && row.user_id === member.user_id
                    ? member
                    : {
                        user_id: row.user_id,
                        email: '',
                        full_name: row.full_name,
                        role: 'member',
                        job_title: null,
                        active: true,
                        created_at: '',
                      }
              )
            : [];
          if (member && !minimalMembers.some((m) => m.user_id === member.user_id)) {
            minimalMembers.unshift(member);
          }
          setMembers(minimalMembers);
        }

        setEscalations((escalationsRes.data as IssueEscalation[] | null) ?? []);
      } else {
        const { data, error } = await issuesPromise;
        if (error) {
          throw new Error(error.message || 'Could not load reported issues.');
        }
        const rawList = Array.isArray(data) ? (data as unknown as ReportedIssueRow[]) : [];
        setRows(rawList.map(sanitizePublicRow));
        setMembers([]);
        setEscalations([]);
      }

      setDrafts({});
      setRowFeedback({});
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to fetch reported issues from Supabase.';
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  }, [canAccessCommittee, isAdmin, member]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues, refreshTrigger]);

  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);

  const membersById = useMemo(() => {
    const map = new Map<string, CommitteeMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const escalationsByIssue = useMemo(() => {
    const map = new Map<string, IssueEscalation[]>();
    for (const esc of escalations) {
      const list = map.get(esc.issue_id) ?? [];
      list.push(esc);
      map.set(esc.issue_id, list);
    }
    return map;
  }, [escalations]);

  const issuesById = useMemo(() => {
    const map = new Map<string, ReportedIssueRow>();
    for (const r of rows) {
      if (r.id !== undefined && r.id !== null) {
        map.set(String(r.id), r);
      }
    }
    return map;
  }, [rows]);

  const handleDraftChange = (
    rowKey: string,
    row: ReportedIssueRow,
    field: keyof RowDraft,
    value: string
  ) => {
    setDrafts((prev) => {
      const base: RowDraft = prev[rowKey] ?? {
        category: normalizeCategoryValue(row.category, row.details ?? ''),
        status: normalizeStatusValue(row.status),
        site_visit_datetime: toDatetimeLocalJHB(row.site_visit_datetime),
        resolved_at: toDatetimeLocalJHB(row.resolved_at),
        committee_notes: row.committee_notes ?? '',
      };

      const next: RowDraft = {
        ...base,
        [field]: value,
      };

      if (field === 'status') {
        if (value === 'Resolved' && !next.resolved_at) {
          next.resolved_at = toDatetimeLocalJHB(new Date().toISOString());
        } else if (value !== 'Resolved') {
          next.resolved_at = '';
        }
      }

      return {
        ...prev,
        [rowKey]: next,
      };
    });
    setRowFeedback((prev) => {
      if (!prev[rowKey]) return prev;
      const copy = { ...prev };
      delete copy[rowKey];
      return copy;
    });
  };

  const handleSaveRow = async (row: ReportedIssueRow, rowKey: string) => {
    const draft = drafts[rowKey];
    if (!draft) return;

    setSavingRowKey(rowKey);
    setRowFeedback((prev) => {
      const copy = { ...prev };
      delete copy[rowKey];
      return copy;
    });

    try {
      const nextStatus = draft.status;
      const wasResolved = String(row.status ?? '').trim().toLowerCase() === 'resolved';
      const parsedDraftResolved = fromDatetimeLocalJHB(draft.resolved_at);
      const nextResolvedAt =
        nextStatus === 'Resolved'
          ? parsedDraftResolved ??
            (wasResolved && row.resolved_at ? row.resolved_at : new Date().toISOString())
          : null;

      const payload = {
        category: normalizeCategoryValue(draft.category, row.details ?? ''),
        status: nextStatus,
        site_visit_datetime: fromDatetimeLocalJHB(draft.site_visit_datetime),
        committee_notes: draft.committee_notes.trim() || null,
        resolved_at: nextResolvedAt,
      };

      const query = supabase.from('reported_issues').update(payload);
      const { data, error } =
        row.id !== undefined && row.id !== null
          ? await query.eq('id', row.id).select().single()
          : await query.eq('ref_no', row.ref_no).select().single();

      if (error) {
        throw new Error(error.message || 'Could not update issue.');
      }

      setRows((prev) =>
        prev.map((item, idx) =>
          getRowKey(item, idx) === rowKey
            ? ((data as ReportedIssueRow) ?? { ...item, ...payload })
            : item
        )
      );
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[rowKey];
        return copy;
      });
      setRowFeedback((prev) => ({
        ...prev,
        [rowKey]: { severity: 'success', text: 'Saved' },
      }));
      onDataChanged?.();
    } catch (err) {
      setRowFeedback((prev) => ({
        ...prev,
        [rowKey]: {
          severity: 'error',
          text: err instanceof Error ? err.message : 'Save failed',
        },
      }));
    } finally {
      setSavingRowKey(null);
    }
  };

  const handleOwnerChange = async (
    row: ReportedIssueRow,
    rowKey: string,
    nextOwnerId: string
  ) => {
    setSavingOwnerKey(rowKey);
    setRowFeedback((prev) => {
      const copy = { ...prev };
      delete copy[rowKey];
      return copy;
    });

    try {
      const assignedTo = nextOwnerId || null;
      const query = supabase.from('reported_issues').update({ assigned_to: assignedTo });
      const { data, error } =
        row.id !== undefined && row.id !== null
          ? await query.eq('id', row.id).select().single()
          : await query.eq('ref_no', row.ref_no).select().single();

      if (error) {
        throw new Error(error.message || 'Could not update owner.');
      }

      setRows((prev) =>
        prev.map((item, idx) =>
          getRowKey(item, idx) === rowKey
            ? ((data as ReportedIssueRow) ?? { ...item, assigned_to: assignedTo })
            : item
        )
      );
      setRowFeedback((prev) => ({
        ...prev,
        [rowKey]: { severity: 'success', text: 'Owner updated' },
      }));
      onDataChanged?.();
    } catch (err) {
      setRowFeedback((prev) => ({
        ...prev,
        [rowKey]: {
          severity: 'error',
          text: err instanceof Error ? err.message : 'Owner update failed',
        },
      }));
    } finally {
      setSavingOwnerKey(null);
    }
  };

  const processCsvFile = (file: File) => {
    setUploadingCsv(true);
    setCsvFeedback(null);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          if (results.errors.length > 0 && results.data.length === 0) {
            throw new Error(`CSV parse error: ${results.errors[0].message}`);
          }

          const byRefNo = new Map<string, Record<string, string | null>>();
          let generatedRefsCount = 0;

          for (const rawRow of results.data) {
            const normalized: Record<string, string> = {};
            for (const [k, v] of Object.entries(rawRow)) {
              normalized[normalizeHeaderKey(k)] = v;
            }

            const rawDate = pickCsvField(normalized, ['date', 'report_date', 'report date']);
            const reportDate = convertCsvDateToIso(rawDate) ?? getTodayDateJHB();
            const reportTime =
              pickCsvField(normalized, ['time', 'report_time', 'report time']) || null;
            const fullName = pickCsvField(normalized, ['name', 'full_name', 'full name']) || null;
            const address = pickCsvField(normalized, ['address', 'street address']) || null;
            const contactNo =
              pickCsvField(normalized, ['contact no', 'contact_no', 'contact', 'phone', 'cell']) ||
              null;
            const meterNo = pickCsvField(normalized, ['meter no', 'meter_no', 'meter']) || null;
            const details =
              pickCsvField(normalized, [
                'details of issue',
                'details',
                'issue details',
                'issue',
              ]) || null;

            if (!address && !details && !fullName) {
              continue;
            }

            let refNo = pickCsvField(normalized, ['ref no', 'ref_no', 'reference no', 'ref']);
            if (!refNo) {
              refNo = buildFallbackRefNo(reportDate, address, details);
              generatedRefsCount += 1;
            }

            const status = normalizeStatusValue(pickCsvField(normalized, ['status']));
            const rawResolved = pickCsvField(normalized, [
              'resolved date',
              'resolved_at',
              'resolved at',
              'date resolved',
            ]);
            const resolvedIso = convertCsvDateToIso(rawResolved);

            const record: Record<string, string | null> = {
              report_date: reportDate,
              report_time: reportTime,
              full_name: fullName,
              address,
              contact_no: contactNo,
              ref_no: refNo,
              meter_no: meterNo,
              details,
              category: normalizeCategoryValue(
                pickCsvField(normalized, ['category']),
                details ?? ''
              ),
              status,
              committee_notes:
                pickCsvField(normalized, ['notes', 'committee_notes', 'committee notes']) || null,
            };

            if (status === 'Resolved') {
              record.resolved_at = resolvedIso
                ? `${resolvedIso}T12:00:00+02:00`
                : new Date().toISOString();
            }

            byRefNo.set(refNo, record);
          }

          const records = Array.from(byRefNo.values());
          if (records.length === 0) {
            throw new Error(
              'No valid rows found. Ensure your CSV uses the resident fields (Date, Time, Name, Address, Contact no., Ref no., Meter no., Details of issue).'
            );
          }

          await saveReportedIssueRecords(records);

          const generatedNote =
            generatedRefsCount > 0
              ? ` (${generatedRefsCount} row${generatedRefsCount === 1 ? '' : 's'} had no Ref no. and received an automatic tracking key)`
              : '';
          setCsvFeedback({
            severity: 'success',
            text: `Uploaded ${records.length} quer${records.length === 1 ? 'y' : 'ies'} from ${file.name}${generatedNote}.`,
          });
          await fetchIssues();
          onDataChanged?.();
        } catch (err) {
          setCsvFeedback({
            severity: 'error',
            text: err instanceof Error ? err.message : 'Unable to upload CSV.',
          });
        } finally {
          setUploadingCsv(false);
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
        }
      },
      error: (err) => {
        setCsvFeedback({
          severity: 'error',
          text: err?.message || 'Unable to read CSV file.',
        });
        setUploadingCsv(false);
      },
    });
  };

  const handleParseResidentPaste = () => {
    setManualFeedback(null);
    const parsed = parseResidentMessageBlock(rawPasteText);
    if (!parsed.address && !parsed.details && !parsed.ref_no && !parsed.full_name) {
      setManualFeedback({
        severity: 'error',
        text: 'Could not detect resident fields in pasted text. Check that lines use labels like Date:, Time:, Name:, Address:, Contact no.:, Ref no.:, Meter no.:, Details of issue:.',
      });
      return;
    }
    setManualForm((prev) => ({
      ...prev,
      ...parsed,
    }));
    setManualFeedback({
      severity: 'success',
      text: 'Parsed resident message into the form below. Review and click "Save Query".',
    });
  };

  const handleSaveManualEntry = async (e: FormEvent) => {
    e.preventDefault();
    setManualFeedback(null);
    setSavingManual(true);

    try {
      const reportDate = manualForm.report_date.trim() || getTodayDateJHB();
      const address = manualForm.address.trim() || null;
      const details = manualForm.details.trim() || null;

      if (!address || !details) {
        throw new Error('Address and Details of issue are required.');
      }

      const refNo =
        manualForm.ref_no.trim() || buildFallbackRefNo(reportDate, address, details);
      const status = normalizeStatusValue(manualForm.status);

      const record: Record<string, string | null> = {
        report_date: reportDate,
        report_time: manualForm.report_time.trim() || null,
        full_name: manualForm.full_name.trim() || null,
        address,
        contact_no: manualForm.contact_no.trim() || null,
        ref_no: refNo,
        meter_no: manualForm.meter_no.trim() || null,
        details,
        category: normalizeCategoryValue(manualForm.category, details),
        status,
        committee_notes: manualForm.committee_notes.trim() || null,
      };

      if (status === 'Resolved') {
        record.resolved_at = new Date().toISOString();
      }

      await saveReportedIssueRecords([record]);

      setManualFeedback({
        severity: 'success',
        text: `Saved query (${refNo}) to JW & City Power register.`,
      });
      setRawPasteText('');
      setManualForm({
        report_date: getTodayDateJHB(),
        report_time: getCurrentTimeJHB(),
        full_name: '',
        address: '',
        contact_no: '',
        ref_no: '',
        meter_no: '',
        details: '',
        category: 'Water',
        status: 'Reported',
        committee_notes: '',
      });
      await fetchIssues();
      onDataChanged?.();
    } catch (err) {
      setManualFeedback({
        severity: 'error',
        text: err instanceof Error ? err.message : 'Unable to save query.',
      });
    } finally {
      setSavingManual(false);
    }
  };

  const summary = useMemo(() => {
    const now = new Date();
    const total = rows.length;
    const resolvedRows = rows.filter(
      (r) => String(r.status ?? '').trim().toLowerCase() === 'resolved'
    );
    const resolved = resolvedRows.length;
    const open = total - resolved;

    const openDaysList = rows
      .filter((r) => String(r.status ?? '').trim().toLowerCase() !== 'resolved')
      .map((r) => {
        const dt = parseReportTimestamp(r.report_date, r.report_time);
        return dt ? getCalendarDaysSince(dt, now) : null;
      })
      .filter((d): d is number => d !== null);

    const oldestOpenDays = openDaysList.length > 0 ? Math.max(...openDaysList) : null;

    return {
      total,
      open,
      resolved,
      oldestOpenDays,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (categoryFilter !== 'All') {
        if (String(row.category ?? '').trim().toLowerCase() !== categoryFilter.toLowerCase()) {
          return false;
        }
      }
      if (statusFilter !== 'All') {
        if (String(row.status ?? '').trim().toLowerCase() !== statusFilter.toLowerCase()) {
          return false;
        }
      }
      if (q) {
        const owner = row.assigned_to ? membersById.get(row.assigned_to) : undefined;
        const publicFields = [
          row.report_date,
          row.report_time,
          row.resident_initials,
          row.address,
          row.ref_no,
          row.category,
          row.details,
          row.status,
        ];
        const adminOnlyFields = canAccessCommittee
          ? [
              row.full_name,
              row.masked_contact,
              row.contact_no,
              row.masked_meter,
              row.meter_no,
              row.committee_notes,
              owner ? formatMemberDisplayName(owner) : '',
            ]
          : [];
        const haystack = [...publicFields, ...adminOnlyFields]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [rows, categoryFilter, statusFilter, searchQuery, canAccessCommittee, membersById]);

  const handleExportIssuesCsv = async (scope: 'filtered' | 'all') => {
    setExportLogWarning(null);
    const sourceRows = scope === 'filtered' ? filteredRows : rows;
    const nowRef = new Date();

    const exportRows = sourceRows.map((r) => {
      const status = normalizeStatusValue(r.status);
      const tracking = getDaysTrackingInfo(r, status, nowRef);
      const owner = r.assigned_to ? membersById.get(r.assigned_to) : undefined;
      const escList = r.id ? escalationsByIssue.get(String(r.id)) ?? [] : [];
      const latestEsc = escList[0];

      return {
        Date: r.report_date ?? '',
        Time: r.report_time ?? '',
        Name: r.full_name ?? '',
        Initials: deriveInitials(r.resident_initials, r.full_name) ?? '',
        Address: r.address ?? '',
        'Contact no.': r.contact_no ?? '',
        'Ref no.': r.ref_no ?? '',
        'Meter no.': r.meter_no ?? '',
        Category: normalizeCategoryValue(r.category, r.details ?? ''),
        'Details of issue': r.details ?? '',
        Status: status,
        Owner: owner
          ? formatMemberDisplayName(owner)
          : r.assigned_to
            ? 'Assigned (Committee)'
            : 'Unassigned',
        Escalations: escList.length,
        'Last Escalation': latestEsc ? formatJHBDateTime(latestEsc.escalated_at) : '',
        'Site Visit Date/Time': r.site_visit_datetime
          ? formatDateTimeDisplay(r.site_visit_datetime)
          : '',
        'Resolved Date/Time': r.resolved_at ? formatDateTimeDisplay(r.resolved_at) : '',
        'Days Tracking': tracking.primaryText,
        Notes: r.committee_notes ?? '',
      };
    });

    const { logWarning } = await exportCsvWithLog({
      exportType: scope === 'filtered' ? 'reported_issues_filtered' : 'reported_issues_all',
      filenamePrefix: 'water_watch_issues',
      rows: exportRows,
      filters:
        scope === 'filtered'
          ? {
              category: categoryFilter,
              status: statusFilter,
              search: searchQuery.trim() || null,
            }
          : { scope: 'all' },
    });

    if (logWarning) {
      setExportLogWarning(logWarning);
    }
  };

  const handleExportEscalationsCsv = async () => {
    setExportLogWarning(null);
    const exportRows = escalations.map((esc) => {
      const issue = issuesById.get(esc.issue_id);
      return {
        'Escalated At (SAST)': formatJHBDateTime(esc.escalated_at),
        'Issue Ref No.': issue?.ref_no ?? '',
        'Issue Address': issue?.address ?? '',
        Channel: esc.channel,
        'Escalated To': esc.escalated_to ?? '',
        'Contact Person': esc.contact_person ?? '',
        Summary: esc.summary,
        Outcome: esc.outcome ?? '',
        'New Reference No.': esc.new_reference_no ?? '',
        'Next Follow-up On': esc.next_follow_up_on ?? '',
        'Logged By': esc.created_by_name ?? '',
      };
    });

    const { logWarning } = await exportCsvWithLog({
      exportType: 'issue_escalations',
      filenamePrefix: 'water_watch_escalations',
      rows: exportRows,
      filters: { total_escalations: escalations.length },
    });

    if (logWarning) {
      setExportLogWarning(logWarning);
    }
  };

  const hasActiveFilters =
    categoryFilter !== 'All' || statusFilter !== 'All' || searchQuery.trim() !== '';

  const now = new Date();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {!canAccessCommittee && (
        <Card sx={{ bgcolor: '#DBEAFE' }}>
          <CardContent
            sx={{
              p: { xs: 2, sm: 2.5 },
              '&:last-child': { pb: { xs: 2, sm: 2.5 } },
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
              <Box
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: 2,
                  bgcolor: '#2563EB',
                  color: '#FFFFFF',
                  border: '2px solid #0F0F14',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  mt: 0.25,
                }}
              >
                <PrivacyTipOutlined sx={{ fontSize: 19 }} />
              </Box>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F0F14' }}>
                  POPIA-Aligned Public Register
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
                  Only the date, time, reporter initials, address, reference number, issue details,
                  status, and days tracking are shown publicly. Full resident names, contact
                  numbers, meter numbers, and internal notes are restricted to committee admins.
                </Typography>
              </Box>
            </Box>
            {onOpenAdminLogin && (
              <Button
                variant="contained"
                onClick={onOpenAdminLogin}
                startIcon={<LockOutlined />}
                sx={{
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  bgcolor: '#FFD600',
                  color: '#0F0F14',
                  '&:hover': { bgcolor: '#FFE433' },
                }}
              >
                Admin Upload / Login
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {canAccessCommittee && (
        <Box
          component="section"
          aria-label="Committee issue management panel"
          sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
        >
          <Card>
            <Box
              sx={{
                px: { xs: 2.25, sm: 3 },
                pt: 2,
                pb: 1.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 1.25,
                borderBottom: '1px solid rgba(145, 158, 171, 0.16)',
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AdminPanelSettingsOutlined
                    sx={{ color: 'primary.main', fontSize: 22 }}
                    aria-hidden="true"
                  />
                  <Box>
                    <Typography variant="h6" sx={{ color: 'text.primary', lineHeight: 1.2 }}>
                      Committee Query Upload, Entry &amp; Exports
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      Manual Joburg Water &amp; City Power queries (no SePush pulls) · Signed in as{' '}
                      {member ? formatMemberDisplayName(member) : 'Committee Member'}
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<DownloadRounded />}
                    onClick={downloadCsvTemplate}
                    sx={{ whiteSpace: 'nowrap', minHeight: 38 }}
                  >
                    Download CSV Template
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<DownloadRounded />}
                    onClick={() => handleExportIssuesCsv('filtered')}
                    disabled={filteredRows.length === 0}
                    sx={{ whiteSpace: 'nowrap', minHeight: 38 }}
                  >
                    Export CSV: Current view ({filteredRows.length})
                  </Button>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<DownloadRounded />}
                    onClick={() => handleExportIssuesCsv('all')}
                    disabled={rows.length === 0}
                    sx={{ whiteSpace: 'nowrap', minHeight: 38 }}
                  >
                    Export CSV: All issues ({rows.length})
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<HistoryOutlined />}
                    onClick={handleExportEscalationsCsv}
                    disabled={escalations.length === 0}
                    sx={{ whiteSpace: 'nowrap', minHeight: 38 }}
                  >
                    Export escalation history (CSV) ({escalations.length})
                  </Button>
                </Box>
              </Box>

              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 1.5,
                  bgcolor: '#F9FAFB',
                  border: '1px solid rgba(145, 158, 171, 0.2)',
                }}
              >
                <PrivacyTipOutlined sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }} />
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Contains residents&apos; personal information. Share only with committee members
                  who need it.
                </Typography>
              </Box>

              {exportLogWarning && <Alert severity="warning">{exportLogWarning}</Alert>}
            </Box>

            <Box sx={{ borderBottom: '1px solid rgba(145, 158, 171, 0.14)', px: { xs: 1, sm: 2 } }}>
              <Tabs
                value={entryMode}
                onChange={(_, next: 'csv' | 'manual') => setEntryMode(next)}
                aria-label="Admin entry method"
                sx={{ minHeight: 42 }}
              >
                <Tab
                  icon={<CloudUploadOutlined sx={{ fontSize: 18 }} />}
                  iconPosition="start"
                  label="CSV Bulk Upload"
                  value="csv"
                  sx={{ minHeight: 42, textTransform: 'none', fontWeight: 600 }}
                />
                <Tab
                  icon={<AddRounded sx={{ fontSize: 18 }} />}
                  iconPosition="start"
                  label="Add / Paste Single Query"
                  value="manual"
                  sx={{ minHeight: 42, textTransform: 'none', fontWeight: 600 }}
                />
              </Tabs>
            </Box>

            <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
              {entryMode === 'csv' ? (
                <Box>
                  <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                    Upload a CSV with resident query columns:{' '}
                    <strong>
                      Date, Time, Name, Address, Contact no., Ref no., Meter no., Details of issue
                    </strong>{' '}
                    (plus optional Category, Status, Notes, Resolved Date). Existing Ref nos. are
                    updated; new rows are added.
                  </Typography>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) processCsvFile(file);
                    }}
                  />

                  <Box
                    role="button"
                    tabIndex={0}
                    aria-label="Upload CSV file"
                    onClick={() => !uploadingCsv && fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !uploadingCsv) {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      if (uploadingCsv) return;
                      const file = e.dataTransfer.files?.[0];
                      if (file) processCsvFile(file);
                    }}
                    sx={{
                      border: '2px dashed #0F0F14',
                      borderRadius: 2.5,
                      bgcolor: isDragging ? '#EDE9FE' : '#F5F4F8',
                      px: 3,
                      py: 3,
                      textAlign: 'center',
                      cursor: uploadingCsv ? 'wait' : 'pointer',
                      transition: 'background-color 150ms ease',
                      '&:hover': {
                        bgcolor: '#EDE9FE',
                      },
                    }}
                  >
                    <CloudUploadOutlined
                      sx={{ fontSize: 32, color: 'primary.main', mb: 0.75 }}
                      aria-hidden="true"
                    />
                    <Typography variant="subtitle2" sx={{ color: 'text.primary', fontWeight: 600 }}>
                      {uploadingCsv
                        ? 'Parsing and uploading CSV...'
                        : 'Drop CSV file here or click to browse'}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}
                    >
                      Accepts standard columns or numbered labels (e.g. 1️⃣Date:, 8️⃣Details of issue:)
                    </Typography>
                  </Box>

                  {csvFeedback && (
                    <Alert severity={csvFeedback.severity} sx={{ mt: 2 }}>
                      {csvFeedback.text}
                    </Alert>
                  )}
                </Box>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                  <Box
                    sx={{
                      p: 2,
                      borderRadius: 2.5,
                      bgcolor: '#F9FAFB',
                      border: '1px solid rgba(145, 158, 171, 0.24)',
                    }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                      Quick Paste from Resident Message
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1.5 }}>
                      Paste a resident&apos;s &quot;HELP US TO SERVE YOU BETTER&quot; message to
                      auto-fill the 8 fields below.
                    </Typography>
                    <TextField
                      multiline
                      minRows={4}
                      maxRows={8}
                      fullWidth
                      size="small"
                      placeholder={RESIDENT_TEMPLATE_PLACEHOLDER}
                      value={rawPasteText}
                      onChange={(e) => setRawPasteText(e.target.value)}
                      sx={{ bgcolor: '#FFFFFF' }}
                    />
                    <Box sx={{ mt: 1.25, display: 'flex', justifyContent: 'flex-end' }}>
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={handleParseResidentPaste}
                        disabled={!rawPasteText.trim()}
                      >
                        Fill fields from message
                      </Button>
                    </Box>
                  </Box>

                  <Box component="form" onSubmit={handleSaveManualEntry}>
                    <Grid container spacing={1.5}>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <TextField
                          label="1. Date"
                          type="date"
                          size="small"
                          fullWidth
                          required
                          value={manualForm.report_date}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, report_date: e.target.value }))
                          }
                          slotProps={{ inputLabel: { shrink: true } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <TextField
                          label="2. Time"
                          type="time"
                          size="small"
                          fullWidth
                          value={manualForm.report_time}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, report_time: e.target.value }))
                          }
                          slotProps={{ inputLabel: { shrink: true } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <TextField
                          label="3. Name (Admin only)"
                          size="small"
                          fullWidth
                          value={manualForm.full_name}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, full_name: e.target.value }))
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <TextField
                          label="5. Contact no. (Admin only)"
                          size="small"
                          fullWidth
                          value={manualForm.contact_no}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, contact_no: e.target.value }))
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          label="4. Address"
                          size="small"
                          fullWidth
                          required
                          value={manualForm.address}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, address: e.target.value }))
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 3 }}>
                        <TextField
                          label="6. Ref no. (Admin only)"
                          size="small"
                          fullWidth
                          placeholder="Auto if blank"
                          value={manualForm.ref_no}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, ref_no: e.target.value }))
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 3 }}>
                        <TextField
                          label="7. Meter no. (Admin only)"
                          size="small"
                          fullWidth
                          value={manualForm.meter_no}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, meter_no: e.target.value }))
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          label="8. Details of issue"
                          size="small"
                          fullWidth
                          required
                          multiline
                          minRows={2}
                          value={manualForm.details}
                          onChange={(e) =>
                            setManualForm((p) => ({ ...p, details: e.target.value }))
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <FormControl size="small" fullWidth>
                          <Select
                            value={manualForm.category}
                            onChange={(e) =>
                              setManualForm((p) => ({ ...p, category: e.target.value }))
                            }
                            inputProps={{ 'aria-label': 'Query category' }}
                          >
                            {ISSUE_CATEGORY_CHOICES.map((cat) => (
                              <MenuItem key={cat} value={cat}>
                                {cat}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <FormControl size="small" fullWidth>
                          <Select
                            value={manualForm.status}
                            onChange={(e) =>
                              setManualForm((p) => ({ ...p, status: e.target.value }))
                            }
                            inputProps={{ 'aria-label': 'Query status' }}
                          >
                            {ISSUE_STATUS_CHOICES.map((st) => (
                              <MenuItem key={st} value={st}>
                                {st}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                    </Grid>

                    <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
                      <Button
                        type="submit"
                        variant="contained"
                        disabled={savingManual}
                        startIcon={<SaveRounded />}
                      >
                        {savingManual ? 'Saving Query...' : 'Save Query'}
                      </Button>
                    </Box>

                    {manualFeedback && (
                      <Alert severity={manualFeedback.severity} sx={{ mt: 2 }}>
                        {manualFeedback.text}
                      </Alert>
                    )}
                  </Box>
                </Box>
              )}
            </CardContent>
          </Card>
        </Box>
      )}

      {loading ? (
        <Box
          aria-busy="true"
          aria-label="Loading reported issues"
          sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
        >
          <Grid container spacing={2.5}>
            {[0, 1, 2, 3].map((i) => (
              <Grid key={i} size={{ xs: 6, lg: 3 }}>
                <Skeleton variant="rounded" height={116} sx={{ borderRadius: 4 }} />
              </Grid>
            ))}
          </Grid>
          <Skeleton variant="rounded" height={76} sx={{ borderRadius: 4 }} />
          <Skeleton variant="rounded" height={340} sx={{ borderRadius: 4 }} />
        </Box>
      ) : fetchError ? (
        <Card
          role="alert"
          sx={{ maxWidth: 560, mx: 'auto', my: 3, p: { xs: 3, sm: 4 }, textAlign: 'center' }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              bgcolor: '#FFE9D5',
              color: '#C2410C',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              mx: 'auto',
            }}
          >
            <ErrorOutlineRounded sx={{ fontSize: 26 }} aria-hidden="true" />
          </Box>
          <Typography variant="h6" sx={{ mt: 2, color: 'text.primary' }}>
            Unable to load reported issues
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
            {fetchError}
          </Typography>
          <Button variant="contained" onClick={fetchIssues} sx={{ mt: 3, minHeight: 44, px: 3 }}>
            Retry
          </Button>
        </Card>
      ) : (
        <>
          <Box component="section" aria-label="Reported issues summary">
            <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <StatCard
              title="Total Issues"
              value={summary.total}
              subtitle="Manual JW & City Power register"
              Icon={AssignmentOutlined}
              iconBg="#DBEAFE"
              iconColor="#2563EB"
            />
          </Grid>

          <Grid size={{ xs: 6, sm: 4 }}>
            <StatCard
              title="Open Issues"
              value={summary.open}
              subtitle={
                summary.oldestOpenDays !== null && summary.open > 0
                  ? `Oldest open: ${summary.oldestOpenDays} ${
                      summary.oldestOpenDays === 1 ? 'day' : 'days'
                    }`
                  : 'Awaiting resolution'
              }
              Icon={HourglassEmptyRounded}
              iconBg={summary.open > 0 ? '#FFD600' : '#BBF7D0'}
              iconColor="#0F0F14"
            />
          </Grid>

          <Grid size={{ xs: 6, sm: 4 }}>
            <StatCard
              title="Resolved Issues"
              value={summary.resolved}
              subtitle={
                summary.total > 0
                  ? `${Math.round((summary.resolved / summary.total) * 100)}% of total`
                  : 'No issues recorded'
              }
              Icon={CheckCircleOutlineRounded}
              iconBg="#BBF7D0"
              iconColor="#0F0F14"
            />
          </Grid>
        </Grid>
      </Box>

      <Card component="section" aria-label="Issue filters">
        <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', lg: 'row' },
              alignItems: { xs: 'stretch', lg: 'center' },
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1.5,
              }}
            >
              <ToggleButtonGroup
                value={categoryFilter}
                exclusive
                size="small"
                onChange={(_, val: string | null) => {
                  if (val !== null) setCategoryFilter(val);
                }}
                aria-label="Category filter"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <ToggleButton
                    key={cat}
                    value={cat}
                    sx={{ minHeight: 40, px: { xs: 1.25, sm: 1.75 }, whiteSpace: 'nowrap' }}
                  >
                    {cat}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>

              <FormControl size="small" sx={{ minWidth: 190, flex: { xs: 1, sm: '0 0 auto' } }}>
                <Select
                  id="issue-status-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  inputProps={{ 'aria-label': 'Filter by status' }}
                  sx={{
                    minHeight: 40,
                    borderRadius: 2.5,
                    bgcolor: '#FFFFFF',
                    fontSize: '0.875rem',
                    fontWeight: 500,
                  }}
                >
                  {STATUS_FILTER_OPTIONS.map((status) => (
                    <MenuItem key={status} value={status}>
                      {status === 'All' ? 'All statuses' : status}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <TextField
                size="small"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  canAccessCommittee
                    ? 'Search address, name, ref no., owner, details...'
                    : 'Search address, ref no., initials, issue details...'
                }
                sx={{ width: { xs: '100%', lg: 320 } }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Search reported issues' },
                  input: {
                    sx: { minHeight: 40, borderRadius: 2.5, bgcolor: '#F9FAFB' },
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded sx={{ color: '#919EAB', fontSize: 20 }} aria-hidden="true" />
                      </InputAdornment>
                    ),
                    endAdornment: searchQuery ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Clear search"
                          onClick={() => setSearchQuery('')}
                        >
                          <CloseRounded fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />
            </Box>
          </Box>
        </CardContent>
      </Card>

      <Card component="section" aria-labelledby="jw-issues-table-heading">
        <CardContent sx={{ p: { xs: 2.25, sm: 3 }, pb: { xs: 2, sm: 2.5 } }}>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
              mb: 2,
            }}
          >
            <Box>
              <Typography id="jw-issues-table-heading" variant="h6" sx={{ color: 'text.primary' }}>
                {canAccessCommittee
                  ? 'JW & City Power: Reported Issues (Committee View)'
                  : 'JW & City Power: Reported Issues'}
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: 'text.secondary', mt: 0.25, fontVariantNumeric: 'tabular-nums' }}
              >
                Showing {filteredRows.length} of {rows.length}{' '}
                {rows.length === 1 ? 'issue' : 'issues'} · ordered by report date (newest first)
              </Typography>
            </Box>

            {hasActiveFilters && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setCategoryFilter('All');
                  setStatusFilter('All');
                  setSearchQuery('');
                }}
                sx={{ minHeight: 36 }}
              >
                Clear filters
              </Button>
            )}
          </Box>

          {filteredRows.length === 0 ? (
            <Box
              sx={{
                py: 5,
                px: 2,
                borderRadius: 2,
                border: '2px dashed #0F0F14',
                bgcolor: '#F5F4F8',
                textAlign: 'center',
              }}
            >
              <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 600 }}>
                {rows.length === 0
                  ? 'No reported issues have been uploaded yet.'
                  : 'No reported issues match the selected filters.'}
              </Typography>
            </Box>
          ) : (
            <TableContainer
              sx={{
                overflowX: 'auto',
                borderRadius: 2,
                border: '2px solid #0F0F14',
              }}
            >
              <Table
                size="small"
                aria-label="Reported issues table"
                sx={{ minWidth: canAccessCommittee ? 1760 : 1020 }}
              >
                <TableHead>
                  <TableRow sx={{ bgcolor: '#EDE9FE' }}>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Date</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Time</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {canAccessCommittee ? 'Name' : 'Initials'}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Address</TableCell>
                    {canAccessCommittee && (
                      <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        Contact No.
                      </TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Ref No.</TableCell>
                    {canAccessCommittee && (
                      <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        Meter No.
                      </TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Category</TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: 240 }}>Details of Issue</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Status</TableCell>
                    {canAccessCommittee && (
                      <>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Owner</TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          Escalations
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          Site Visit Date/Time
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          Resolved Date/Time
                        </TableCell>
                      </>
                    )}
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Days Open
                    </TableCell>
                    {canAccessCommittee && (
                      <>
                        <TableCell sx={{ fontWeight: 700, minWidth: 210 }}>
                          Committee Notes
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Action</TableCell>
                      </>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRows.map((row, idx) => {
                    const rowKey = getRowKey(row, idx);
                    const draft = drafts[rowKey];
                    const hasChanges = Boolean(draft);
                    const isSaving = savingRowKey === rowKey;
                    const isSavingOwner = savingOwnerKey === rowKey;
                    const feedback = rowFeedback[rowKey];

                    const issueEscalations = row.id
                      ? escalationsByIssue.get(String(row.id)) ?? []
                      : [];
                    const currentOwnerId = row.assigned_to ?? '';
                    const inactiveAssignedMember =
                      currentOwnerId &&
                      !activeMembers.some((m) => m.user_id === currentOwnerId)
                        ? membersById.get(currentOwnerId)
                        : undefined;

                    const currentCategory = draft
                      ? draft.category
                      : normalizeCategoryValue(row.category, row.details ?? '');
                    const currentStatus = draft
                      ? draft.status
                      : normalizeStatusValue(row.status);
                    const statusStyle =
                      STATUS_STYLES[currentStatus.toLowerCase()] ?? STATUS_STYLES.reported;

                    const categoryStyle =
                      CATEGORY_STYLES[currentCategory.toLowerCase()] ?? {
                        color: '#637381',
                        bg: '#F4F6F8',
                        border: '#DFE3E8',
                      };

                    const previewRow: ReportedIssueRow = draft
                      ? {
                          ...row,
                          status: draft.status,
                          resolved_at: fromDatetimeLocalJHB(draft.resolved_at),
                        }
                      : row;
                    const tracking = getDaysTrackingInfo(previewRow, currentStatus, now);

                    const siteVisitText = row.site_visit_datetime
                      ? formatDateTimeDisplay(row.site_visit_datetime)
                      : '';

                    const trackingTextColor =
                      tracking.tone === 'resolved'
                        ? '#007867'
                        : tracking.tone === 'urgent'
                          ? '#C2410C'
                          : tracking.tone === 'warning'
                            ? '#B76E00'
                            : 'text.primary';

                    return (
                      <TableRow
                        key={rowKey}
                        hover
                        sx={{ '& td': { verticalAlign: 'top', py: 1.5 } }}
                      >
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {formatDateDisplay(row.report_date)}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {formatTimeDisplay(row.report_time)}
                        </TableCell>

                        <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {canAccessCommittee
                            ? row.full_name ||
                              deriveInitials(row.resident_initials, row.full_name) ||
                              '—'
                            : deriveInitials(row.resident_initials, row.full_name) || '—'}
                        </TableCell>

                        <TableCell sx={{ minWidth: 170 }}>{row.address || '—'}</TableCell>

                        {canAccessCommittee && (
                          <TableCell
                            sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {row.contact_no || row.masked_contact || '—'}
                          </TableCell>
                        )}

                        <TableCell
                          sx={{
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 600,
                          }}
                        >
                          {row.ref_no || '—'}
                        </TableCell>

                        {canAccessCommittee && (
                          <TableCell
                            sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {row.meter_no || row.masked_meter || '—'}
                          </TableCell>
                        )}

                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {canAccessCommittee ? (
                            <Select
                              size="small"
                              value={currentCategory}
                              disabled={isSaving}
                              onChange={(e) =>
                                handleDraftChange(rowKey, row, 'category', e.target.value)
                              }
                              inputProps={{ 'aria-label': `Category for ${row.ref_no || rowKey}` }}
                              sx={{ minWidth: 125, bgcolor: '#FFFFFF', fontSize: '0.8125rem' }}
                            >
                              {ISSUE_CATEGORY_CHOICES.map((opt) => (
                                <MenuItem key={opt} value={opt}>
                                  {opt}
                                </MenuItem>
                              ))}
                            </Select>
                          ) : currentCategory ? (
                            <PillBadge label={currentCategory} palette={categoryStyle} />
                          ) : (
                            '—'
                          )}
                        </TableCell>

                        <TableCell
                          sx={{ minWidth: 240, whiteSpace: 'pre-line', wordBreak: 'break-word' }}
                        >
                          {row.details || '—'}
                        </TableCell>

                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {canAccessCommittee ? (
                            <Select
                              size="small"
                              value={currentStatus}
                              disabled={isSaving}
                              onChange={(e) =>
                                handleDraftChange(rowKey, row, 'status', e.target.value)
                              }
                              inputProps={{ 'aria-label': `Status for ${row.ref_no || rowKey}` }}
                              sx={{ minWidth: 175, bgcolor: '#FFFFFF', fontSize: '0.8125rem' }}
                            >
                              {ISSUE_STATUS_CHOICES.map((opt) => (
                                <MenuItem key={opt} value={opt}>
                                  {opt}
                                </MenuItem>
                              ))}
                            </Select>
                          ) : (
                            <Box
                              sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'flex-start',
                                gap: 0.5,
                              }}
                            >
                              <PillBadge label={currentStatus} palette={statusStyle} />
                              {siteVisitText && (
                                <Typography
                                  variant="caption"
                                  sx={{
                                    color: 'text.secondary',
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  Site visit: {siteVisitText}
                                </Typography>
                              )}
                            </Box>
                          )}
                        </TableCell>

                        {canAccessCommittee && (
                          <>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <Select
                                size="small"
                                displayEmpty
                                value={currentOwnerId}
                                disabled={isSavingOwner || isSaving}
                                onChange={(e) =>
                                  handleOwnerChange(row, rowKey, e.target.value)
                                }
                                inputProps={{ 'aria-label': `Owner for ${row.ref_no || rowKey}` }}
                                sx={{ minWidth: 175, bgcolor: '#FFFFFF', fontSize: '0.8125rem' }}
                              >
                                <MenuItem value="">Unassigned</MenuItem>
                                {inactiveAssignedMember && (
                                  <MenuItem value={inactiveAssignedMember.user_id}>
                                    {formatMemberDisplayName(inactiveAssignedMember, false)} (inactive)
                                  </MenuItem>
                                )}
                                {currentOwnerId &&
                                  !inactiveAssignedMember &&
                                  !activeMembers.some((m) => m.user_id === currentOwnerId) && (
                                    <MenuItem value={currentOwnerId}>Assigned (Committee)</MenuItem>
                                  )}
                                {activeMembers.map((m) => (
                                  <MenuItem key={m.user_id} value={m.user_id}>
                                    {formatMemberDisplayName(m, false)}
                                  </MenuItem>
                                ))}
                              </Select>
                            </TableCell>

                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <Button
                                size="small"
                                variant={issueEscalations.length > 0 ? 'outlined' : 'contained'}
                                color={issueEscalations.length > 0 ? 'primary' : 'warning'}
                                startIcon={<HistoryOutlined sx={{ fontSize: 16 }} />}
                                endIcon={
                                  <Chip
                                    size="small"
                                    label={issueEscalations.length}
                                    sx={{
                                      height: 20,
                                      fontSize: '0.7rem',
                                      fontWeight: 700,
                                      pointerEvents: 'none',
                                    }}
                                  />
                                }
                                onClick={() => setActiveEscalationIssue(row)}
                                sx={{ minHeight: 36, whiteSpace: 'nowrap' }}
                              >
                                Escalations
                              </Button>
                            </TableCell>

                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <TextField
                                type="datetime-local"
                                size="small"
                                disabled={isSaving}
                                value={
                                  draft
                                    ? draft.site_visit_datetime
                                    : toDatetimeLocalJHB(row.site_visit_datetime)
                                }
                                onChange={(e) =>
                                  handleDraftChange(
                                    rowKey,
                                    row,
                                    'site_visit_datetime',
                                    e.target.value
                                  )
                                }
                                slotProps={{
                                  htmlInput: {
                                    'aria-label': `Site visit datetime for ${row.ref_no || rowKey}`,
                                  },
                                }}
                                sx={{ minWidth: 195, bgcolor: '#FFFFFF' }}
                              />
                            </TableCell>

                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <TextField
                                type="datetime-local"
                                size="small"
                                disabled={isSaving || currentStatus !== 'Resolved'}
                                value={
                                  draft
                                    ? draft.resolved_at
                                    : toDatetimeLocalJHB(row.resolved_at)
                                }
                                onChange={(e) =>
                                  handleDraftChange(rowKey, row, 'resolved_at', e.target.value)
                                }
                                slotProps={{
                                  htmlInput: {
                                    'aria-label': `Resolved datetime for ${row.ref_no || rowKey}`,
                                  },
                                }}
                                sx={{ minWidth: 195, bgcolor: '#FFFFFF' }}
                              />
                            </TableCell>
                          </>
                        )}

                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 700, color: trackingTextColor }}
                          >
                            {tracking.primaryText}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {tracking.secondaryText}
                          </Typography>
                        </TableCell>

                        {canAccessCommittee && (
                          <>
                            <TableCell
                              sx={{
                                minWidth: 210,
                                whiteSpace: 'pre-line',
                                wordBreak: 'break-word',
                              }}
                            >
                              <TextField
                                size="small"
                                multiline
                                minRows={1}
                                maxRows={3}
                                fullWidth
                                disabled={isSaving}
                                placeholder="Add committee notes..."
                                value={draft ? draft.committee_notes : row.committee_notes ?? ''}
                                onChange={(e) =>
                                  handleDraftChange(rowKey, row, 'committee_notes', e.target.value)
                                }
                                slotProps={{
                                  htmlInput: {
                                    'aria-label': `Committee notes for ${row.ref_no || rowKey}`,
                                  },
                                }}
                                sx={{ bgcolor: '#FFFFFF' }}
                              />
                            </TableCell>

                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                <Button
                                  size="small"
                                  variant="contained"
                                  disabled={!hasChanges || isSaving}
                                  startIcon={<SaveRounded sx={{ fontSize: 16 }} />}
                                  onClick={() => handleSaveRow(row, rowKey)}
                                  sx={{ minHeight: 34, px: 1.5 }}
                                >
                                  {isSaving ? 'Saving...' : 'Save'}
                                </Button>
                                {feedback && (
                                  <Typography
                                    variant="caption"
                                    sx={{
                                      color:
                                        feedback.severity === 'error'
                                          ? 'error.main'
                                          : 'secondary.main',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {feedback.text}
                                  </Typography>
                                )}
                              </Box>
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
        </>
      )}

      {canAccessCommittee && (
        <IssueEscalationDialog
          open={Boolean(activeEscalationIssue)}
          issue={activeEscalationIssue}
          members={members}
          isAdmin={Boolean(isAdmin)}
          onClose={() => setActiveEscalationIssue(null)}
          onEscalationSaved={async (updatedIssue) => {
            if (updatedIssue) {
              setActiveEscalationIssue(updatedIssue);
            }
            await fetchIssues();
            onDataChanged?.();
          }}
        />
      )}
    </Box>
  );
}
