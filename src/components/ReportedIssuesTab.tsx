import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import Papa from 'papaparse';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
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
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import CloudSyncOutlined from '@mui/icons-material/CloudSyncOutlined';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded';
import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined';
import SaveRounded from '@mui/icons-material/SaveRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { SUPER_ADMIN_EMAIL } from '../config.js';
import { createEphemeralSupabaseClient, supabase } from '../lib/supabase';
import { JHB_TIMEZONE } from '../utils/time';
import { SepushPullsTab } from './SepushPullsTab';

export interface ReportedIssueRow {
  id?: string | number;
  report_date: string | null;
  report_time: string | null;
  resident_initials?: string | null;
  full_name?: string | null;
  address: string | null;
  masked_contact?: string | null;
  contact_no?: string | null;
  ref_no: string | null;
  masked_meter?: string | null;
  meter_no?: string | null;
  category: string | null;
  details: string | null;
  status: string | null;
  site_visit_datetime: string | null;
  resolved_at: string | null;
  committee_notes: string | null;
}

interface RowDraft {
  status: string;
  site_visit_datetime: string;
  committee_notes: string;
}

const CATEGORY_OPTIONS = ['All', 'Water', 'Electricity', 'Both'] as const;
const ISSUE_STATUS_CHOICES = [
  'Reported',
  'Escalated to JW',
  'Site Visit Scheduled',
  'In Progress',
  'Resolved',
] as const;
const STATUS_FILTER_OPTIONS = ['All', ...ISSUE_STATUS_CHOICES] as const;

interface BadgePalette {
  color: string;
  bg: string;
  border: string;
}

const STATUS_STYLES: Record<string, BadgePalette> = {
  reported: { color: '#637381', bg: '#F4F6F8', border: '#DFE3E8' },
  'escalated to jw': { color: '#C2410C', bg: '#FFE9D5', border: '#F9B889' },
  'site visit scheduled': { color: '#0068A8', bg: '#E6F2FA', border: '#B6DCF2' },
  'in progress': { color: '#B76E00', bg: '#FFF5CC', border: '#F2D379' },
  resolved: { color: '#007867', bg: '#E6F4F1', border: '#B2DFD7' },
};

const CATEGORY_STYLES: Record<string, BadgePalette> = {
  water: { color: '#004B7A', bg: '#E6F2FA', border: '#B6DCF2' },
  electricity: { color: '#B76E00', bg: '#FFF5CC', border: '#F2D379' },
  both: { color: '#007867', bg: '#E6F4F1', border: '#B2DFD7' },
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
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '')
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

function normalizeCategoryValue(raw: string | null | undefined): string {
  const clean = String(raw ?? '').trim();
  if (!clean) return 'Water';
  const match = ['Water', 'Electricity', 'Both'].find(
    (c) => c.toLowerCase() === clean.toLowerCase()
  );
  return match ?? clean;
}

function getRowResolutionMs(row: ReportedIssueRow): number | null {
  const start = parseReportTimestamp(row.report_date, row.report_time);
  const end = parseTimestamp(row.resolved_at);
  if (!start || !end) return null;
  const diff = end.getTime() - start.getTime();
  return diff >= 0 ? diff : null;
}

function getRowKey(row: ReportedIssueRow, idx: number): string {
  return String(row.id ?? row.ref_no ?? `row-${idx}`);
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
                fontSize: { xs: '1.625rem', sm: '2rem' },
              }}
            >
              {value}
            </Typography>
          </Box>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: 3,
              bgcolor: iconBg,
              color: iconColor,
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
          sx={{ mt: 1.5, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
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
        border: `1px solid ${palette.border}`,
        bgcolor: palette.bg,
        color: palette.color,
        fontSize: '0.75rem',
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Box>
  );
}

export function ReportedIssuesTab({
  refreshTrigger = 0,
  user = null,
}: {
  refreshTrigger?: number;
  user?: User | null;
}) {
  const isAdmin = Boolean(user);
  const isSuperAdmin =
    isAdmin &&
    (user?.email ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL.trim().toLowerCase();

  const [adminTab, setAdminTab] = useState<'issues' | 'pulls'>('issues');
  const [rows, setRows] = useState<ReportedIssueRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setAdminTab('issues');
    }
  }, [isAdmin]);

  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [savingRowKey, setSavingRowKey] = useState<string | null>(null);
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { severity: 'success' | 'error'; text: string }>
  >({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvFeedback, setCsvFeedback] = useState<{
    severity: 'success' | 'error';
    text: string;
  } | null>(null);

  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminCreateFeedback, setAdminCreateFeedback] = useState<{
    severity: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const source = isAdmin ? 'reported_issues' : 'public_reported_issues';
      const { data, error } = await supabase
        .from(source)
        .select('*')
        .order('report_date', { ascending: false });

      if (error) {
        throw new Error(error.message || 'Could not load reported water issues.');
      }
      setRows(Array.isArray(data) ? (data as ReportedIssueRow[]) : []);
      setDrafts({});
      setRowFeedback({});
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to fetch reported water issues from Supabase.';
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues, refreshTrigger]);

  const handleDraftChange = (
    rowKey: string,
    row: ReportedIssueRow,
    field: keyof RowDraft,
    value: string
  ) => {
    setDrafts((prev) => {
      const base = prev[rowKey] ?? {
        status: normalizeStatusValue(row.status),
        site_visit_datetime: toDatetimeLocalJHB(row.site_visit_datetime),
        committee_notes: row.committee_notes ?? '',
      };
      return {
        ...prev,
        [rowKey]: {
          ...base,
          [field]: value,
        },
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
      const nextResolvedAt =
        nextStatus === 'Resolved'
          ? wasResolved && row.resolved_at
            ? row.resolved_at
            : new Date().toISOString()
          : null;

      const payload = {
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
          let skippedMissingRef = 0;

          for (const rawRow of results.data) {
            const normalized: Record<string, string> = {};
            for (const [k, v] of Object.entries(rawRow)) {
              normalized[normalizeHeaderKey(k)] = v;
            }

            const refNo = pickCsvField(normalized, ['ref no', 'ref_no', 'reference no', 'ref']);
            if (!refNo) {
              skippedMissingRef += 1;
              continue;
            }

            const rawDate = pickCsvField(normalized, ['date', 'report_date', 'report date']);
            const reportDate = convertCsvDateToIso(rawDate);
            const status = normalizeStatusValue(pickCsvField(normalized, ['status']));

            const record: Record<string, string | null> = {
              report_date: reportDate,
              report_time: pickCsvField(normalized, ['time', 'report_time', 'report time']) || null,
              full_name: pickCsvField(normalized, ['name', 'full_name', 'full name']) || null,
              address: pickCsvField(normalized, ['address']) || null,
              contact_no:
                pickCsvField(normalized, ['contact no', 'contact_no', 'contact', 'phone']) || null,
              ref_no: refNo,
              meter_no: pickCsvField(normalized, ['meter no', 'meter_no', 'meter']) || null,
              details:
                pickCsvField(normalized, ['details of issue', 'details', 'issue details']) || null,
              category: normalizeCategoryValue(pickCsvField(normalized, ['category'])),
              status,
              committee_notes:
                pickCsvField(normalized, ['notes', 'committee_notes', 'committee notes']) || null,
            };

            if (status === 'Resolved') {
              record.resolved_at = new Date().toISOString();
            }

            byRefNo.set(refNo, record);
          }

          const records = Array.from(byRefNo.values());
          if (records.length === 0) {
            throw new Error(
              'No valid rows found. Ensure the CSV includes a "Ref no." column with values.'
            );
          }

          const { error } = await supabase
            .from('reported_issues')
            .upsert(records, { onConflict: 'ref_no' });

          if (error) {
            throw new Error(error.message || 'Upsert into reported_issues failed.');
          }

          const skippedNote =
            skippedMissingRef > 0
              ? ` (${skippedMissingRef} row${skippedMissingRef === 1 ? '' : 's'} skipped without Ref no.)`
              : '';
          setCsvFeedback({
            severity: 'success',
            text: `Upserted ${records.length} issue${records.length === 1 ? '' : 's'} from ${file.name}${skippedNote}.`,
          });
          await fetchIssues();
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

  const handleCreateAdminUser = async (e: FormEvent) => {
    e.preventDefault();
    setAdminCreateFeedback(null);
    setCreatingAdmin(true);

    try {
      const tempClient = createEphemeralSupabaseClient();
      const targetEmail = newAdminEmail.trim();
      const { data, error } = await tempClient.auth.signUp({
        email: targetEmail,
        password: newAdminPassword,
      });

      if (error) {
        throw new Error(error.message || 'Unable to create admin user.');
      }

      const createdEmail = data?.user?.email ?? targetEmail;
      setAdminCreateFeedback({
        severity: 'success',
        text: `Admin account created for ${createdEmail}.`,
      });
      setNewAdminEmail('');
      setNewAdminPassword('');
    } catch (err) {
      setAdminCreateFeedback({
        severity: 'error',
        text: err instanceof Error ? err.message : 'Unable to create admin user.',
      });
    } finally {
      setCreatingAdmin(false);
    }
  };

  const summary = useMemo(() => {
    const total = rows.length;
    const resolvedRows = rows.filter(
      (r) => String(r.status ?? '').trim().toLowerCase() === 'resolved'
    );
    const resolved = resolvedRows.length;
    const open = total - resolved;

    const durations = rows
      .map((r) => getRowResolutionMs(r))
      .filter((ms): ms is number => ms !== null);

    const avgMs =
      durations.length > 0
        ? durations.reduce((sum, val) => sum + val, 0) / durations.length
        : null;

    return {
      total,
      open,
      resolved,
      avgResolutionText: formatDurationMs(avgMs),
      timedResolvedCount: durations.length,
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
        const haystack = [
          row.report_date,
          row.report_time,
          row.resident_initials,
          row.full_name,
          row.address,
          row.masked_contact,
          row.contact_no,
          row.ref_no,
          row.masked_meter,
          row.meter_no,
          row.category,
          row.details,
          row.status,
          row.committee_notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [rows, categoryFilter, statusFilter, searchQuery]);

  const hasActiveFilters =
    categoryFilter !== 'All' || statusFilter !== 'All' || searchQuery.trim() !== '';

  const adminHeader = isAdmin ? (
    <Card sx={{ borderRadius: 3 }}>
      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          pt: 1.5,
          pb: 1,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          borderBottom: '1px solid rgba(145, 158, 171, 0.16)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AdminPanelSettingsOutlined sx={{ color: 'primary.main', fontSize: 22 }} aria-hidden="true" />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
            Admin Section
          </Typography>
        </Box>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Signed in as {user?.email}
        </Typography>
      </Box>
      <Tabs
        value={adminTab}
        onChange={(_, next: 'issues' | 'pulls') => setAdminTab(next)}
        aria-label="Admin section tabs"
        variant="scrollable"
        scrollButtons="auto"
        sx={{
          px: { xs: 1, sm: 2 },
          minHeight: 44,
          '& .MuiTab-root': {
            minHeight: 44,
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '0.875rem',
          },
        }}
      >
        <Tab
          icon={<AssignmentOutlined sx={{ fontSize: 18 }} />}
          iconPosition="start"
          label="Reported Issues"
          value="issues"
          id="admin-tab-issues"
          aria-controls="admin-panel-issues"
        />
        <Tab
          icon={<CloudSyncOutlined sx={{ fontSize: 18 }} />}
          iconPosition="start"
          label="SePush Pulls"
          value="pulls"
          id="admin-tab-pulls"
          aria-controls="admin-panel-pulls"
        />
      </Tabs>
    </Card>
  ) : null;

  if (isAdmin && adminTab === 'pulls') {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {adminHeader}
        <Box id="admin-panel-pulls" role="tabpanel" aria-labelledby="admin-tab-pulls">
          <SepushPullsTab refreshTrigger={refreshTrigger} />
        </Box>
      </Box>
    );
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {adminHeader}
        <Box
          aria-busy="true"
          aria-label="Loading reported water issues"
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
      </Box>
    );
  }

  if (fetchError) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {adminHeader}
        <Card
          role="alert"
          sx={{ maxWidth: 560, mx: 'auto', my: 5, p: { xs: 3, sm: 4 }, textAlign: 'center' }}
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
            Unable to load reported water issues
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
            {fetchError}
          </Typography>
          <Button variant="contained" onClick={fetchIssues} sx={{ mt: 3, minHeight: 44, px: 3 }}>
            Retry
          </Button>
        </Card>
      </Box>
    );
  }

  return (
    <Box
      id={isAdmin ? 'admin-panel-issues' : undefined}
      role={isAdmin ? 'tabpanel' : undefined}
      aria-labelledby={isAdmin ? 'admin-tab-issues' : undefined}
      sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
    >
      {adminHeader}

      {isAdmin && (
        <Box
          component="section"
          aria-label="Admin management panel"
          sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
        >
          <Card>
            <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <AdminPanelSettingsOutlined
                  sx={{ color: 'primary.main', fontSize: 22 }}
                  aria-hidden="true"
                />
                <Typography variant="h6" sx={{ color: 'text.primary' }}>
                  Admin CSV Import
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                Upload a CSV with columns: Date, Time, Name, Address, Contact no., Ref no., Meter
                no., Details of issue, Category, Status, Notes. Rows are upserted on Ref no.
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
                  border: '2px dashed',
                  borderColor: isDragging ? 'primary.main' : 'rgba(145, 158, 171, 0.4)',
                  borderRadius: 3,
                  bgcolor: isDragging ? '#E6F2FA' : '#F9FAFB',
                  px: 3,
                  py: 3,
                  textAlign: 'center',
                  cursor: uploadingCsv ? 'wait' : 'pointer',
                  transition: 'background-color 150ms ease, border-color 150ms ease',
                  '&:hover': {
                    borderColor: 'primary.main',
                    bgcolor: '#F0F7FC',
                  },
                }}
              >
                <CloudUploadOutlined
                  sx={{ fontSize: 32, color: 'primary.main', mb: 0.75 }}
                  aria-hidden="true"
                />
                <Typography variant="subtitle2" sx={{ color: 'text.primary', fontWeight: 600 }}>
                  {uploadingCsv
                    ? 'Parsing and upserting CSV...'
                    : 'Drop CSV file here or click to browse'}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}
                >
                  Dates are automatically converted to YYYY-MM-DD format
                </Typography>
              </Box>

              {csvFeedback && (
                <Alert severity={csvFeedback.severity} sx={{ mt: 2 }}>
                  {csvFeedback.text}
                </Alert>
              )}
            </CardContent>
          </Card>

          {isSuperAdmin && (
            <Card>
              <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <PersonAddOutlined
                    sx={{ color: 'primary.main', fontSize: 22 }}
                    aria-hidden="true"
                  />
                  <Typography variant="h6" sx={{ color: 'text.primary' }}>
                    Create Admin User
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                  Super admin control ({SUPER_ADMIN_EMAIL}) for provisioning new committee admin
                  accounts.
                </Typography>

                <Box
                  component="form"
                  onSubmit={handleCreateAdminUser}
                  sx={{
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    alignItems: { xs: 'stretch', sm: 'flex-start' },
                    gap: 1.5,
                  }}
                >
                  <TextField
                    label="New admin email"
                    type="email"
                    size="small"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    required
                    disabled={creatingAdmin}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    label="Temporary password"
                    type="password"
                    size="small"
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    required
                    slotProps={{ htmlInput: { minLength: 6 } }}
                    disabled={creatingAdmin}
                    sx={{ flex: 1 }}
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={creatingAdmin}
                    sx={{ minHeight: 40, px: 2.5, whiteSpace: 'nowrap' }}
                  >
                    {creatingAdmin ? 'Creating...' : 'Create Admin User'}
                  </Button>
                </Box>

                {adminCreateFeedback && (
                  <Alert severity={adminCreateFeedback.severity} sx={{ mt: 2 }}>
                    {adminCreateFeedback.text}
                  </Alert>
                )}
              </CardContent>
            </Card>
          )}
        </Box>
      )}

      <Box component="section" aria-label="Reported issues summary">
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Total Issues"
              value={summary.total}
              subtitle={isAdmin ? 'Records in reported_issues' : 'Logged in public register'}
              Icon={AssignmentOutlined}
              iconBg="#E6F2FA"
              iconColor="#0068A8"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Open Issues"
              value={summary.open}
              subtitle="Awaiting resolution"
              Icon={HourglassEmptyRounded}
              iconBg={summary.open > 0 ? '#FFE9D5' : '#E6F4F1'}
              iconColor={summary.open > 0 ? '#C2410C' : '#007867'}
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Resolved Issues"
              value={summary.resolved}
              subtitle={
                summary.total > 0
                  ? `${Math.round((summary.resolved / summary.total) * 100)}% of total`
                  : 'No issues recorded'
              }
              Icon={CheckCircleOutlineRounded}
              iconBg="#E6F4F1"
              iconColor="#007867"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Average Resolution Time"
              value={summary.avgResolutionText}
              subtitle={
                summary.timedResolvedCount > 0
                  ? `Across ${summary.timedResolvedCount} resolved ${
                      summary.timedResolvedCount === 1 ? 'issue' : 'issues'
                    }`
                  : 'From report date to resolution'
              }
              Icon={ScheduleRounded}
              iconBg="#FFF5CC"
              iconColor="#B76E00"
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
                placeholder="Search address, ref no., details..."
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
                {isAdmin ? 'JW: reported water issues (Admin View)' : 'JW: reported water issues'}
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
                bgcolor: '#F4F6F8',
                textAlign: 'center',
              }}
            >
              <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 500 }}>
                {rows.length === 0
                  ? 'No reported water issues have been published yet.'
                  : 'No reported issues match the selected filters.'}
              </Typography>
            </Box>
          ) : (
            <TableContainer
              sx={{
                overflowX: 'auto',
                borderRadius: 2,
                border: '1px solid rgba(145, 158, 171, 0.2)',
              }}
            >
              <Table
                size="small"
                aria-label="Reported water issues table"
                sx={{ minWidth: isAdmin ? 1380 : 1120 }}
              >
                <TableHead>
                  <TableRow sx={{ bgcolor: '#F4F6F8' }}>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Report Date</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Time</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {isAdmin ? 'Full Name' : 'Initials'}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Address</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {isAdmin ? 'Contact No.' : 'Contact'}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Ref No.</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {isAdmin ? 'Meter No.' : 'Meter'}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Category</TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: 220 }}>Details</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Status</TableCell>
                    {isAdmin && (
                      <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        Site Visit Date/Time
                      </TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Resolution Duration
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: isAdmin ? 220 : 180 }}>
                      Committee Notes
                    </TableCell>
                    {isAdmin && (
                      <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Action</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRows.map((row, idx) => {
                    const rowKey = getRowKey(row, idx);
                    const draft = drafts[rowKey];
                    const hasChanges = Boolean(draft);
                    const isSaving = savingRowKey === rowKey;
                    const feedback = rowFeedback[rowKey];

                    const currentStatus = draft
                      ? draft.status
                      : normalizeStatusValue(row.status);
                    const statusStyle =
                      STATUS_STYLES[currentStatus.toLowerCase()] ?? STATUS_STYLES.reported;

                    const categoryText = String(row.category ?? '').trim();
                    const categoryStyle =
                      CATEGORY_STYLES[categoryText.toLowerCase()] ?? {
                        color: '#637381',
                        bg: '#F4F6F8',
                        border: '#DFE3E8',
                      };

                    const resMs = getRowResolutionMs(row);
                    const durationText = resMs !== null ? formatDurationMs(resMs) : '—';
                    const siteVisitText = row.site_visit_datetime
                      ? formatDateTimeDisplay(row.site_visit_datetime)
                      : '';

                    const displayName = isAdmin
                      ? row.full_name || row.resident_initials || '—'
                      : row.resident_initials || '—';
                    const displayContact = isAdmin
                      ? row.contact_no || row.masked_contact || '—'
                      : row.masked_contact || '—';
                    const displayMeter = isAdmin
                      ? row.meter_no || row.masked_meter || '—'
                      : row.masked_meter || '—';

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
                          {displayName}
                        </TableCell>
                        <TableCell sx={{ minWidth: 150 }}>{row.address || '—'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {displayContact}
                        </TableCell>
                        <TableCell
                          sx={{
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 600,
                          }}
                        >
                          {row.ref_no || '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {displayMeter}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {categoryText ? (
                            <PillBadge label={categoryText} palette={categoryStyle} />
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell
                          sx={{ minWidth: 220, whiteSpace: 'pre-line', wordBreak: 'break-word' }}
                        >
                          {row.details || '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {isAdmin ? (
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

                        {isAdmin && (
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
                        )}

                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {durationText}
                        </TableCell>

                        <TableCell
                          sx={{
                            minWidth: isAdmin ? 220 : 180,
                            whiteSpace: 'pre-line',
                            wordBreak: 'break-word',
                          }}
                        >
                          {isAdmin ? (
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
                          ) : (
                            row.committee_notes || '—'
                          )}
                        </TableCell>

                        {isAdmin && (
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
    </Box>
  );
}
