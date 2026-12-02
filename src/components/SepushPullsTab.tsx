import { useCallback, useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import CloudSyncOutlined from '@mui/icons-material/CloudSyncOutlined';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import KeyRounded from '@mui/icons-material/KeyRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { PULLS_CSV_URL, RUNS_CSV_URL } from '../config.js';
import type { NoteRow, RunRow } from '../types/water';
import { formatJHBDateTime, parseIsoTimestamp } from '../utils/time';

const ADMIN_RETENTION_DAYS = 365;
const ALL_NOTES_ARCHIVE_KEY = 'waterwatch_all_sepush_notes_1yr_v1';

function isWithinDays(isoString: string | null | undefined, days: number, nowMs: number): boolean {
  if (!isoString) return false;
  const dt = parseIsoTimestamp(isoString);
  if (!dt) return false;
  return dt.getTime() >= nowMs - days * 86400000;
}

function mergeAllNotesArchive(incoming: NoteRow[]): NoteRow[] {
  let existing: NoteRow[] = [];
  try {
    const raw = window.localStorage.getItem(ALL_NOTES_ARCHIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed as NoteRow[];
    }
  } catch {
    existing = [];
  }

  const nowMs = Date.now();
  const byKey = new Map<string, NoteRow>();
  for (const n of existing) {
    if (n && isWithinDays(n.created, ADMIN_RETENTION_DAYS, nowMs)) {
      byKey.set(`${n.suburb}|${n.created}|${n.body}`, n);
    }
  }
  for (const n of incoming) {
    if (n && isWithinDays(n.created, ADMIN_RETENTION_DAYS, nowMs)) {
      byKey.set(`${n.suburb}|${n.created}|${n.body}`, n);
    }
  }

  const merged = Array.from(byKey.values()).sort((a, b) => {
    const ta = parseIsoTimestamp(a.created)?.getTime() ?? 0;
    const tb = parseIsoTimestamp(b.created)?.getTime() ?? 0;
    return tb - ta;
  });

  try {
    window.localStorage.setItem(ALL_NOTES_ARCHIVE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }

  return merged;
}

export interface SepushPullRow {
  pulled_at: string;
  command: string;
  status: string;
  areas_attempted: number | null;
  areas_succeeded: number | null;
  new_notes: number | null;
  credits_remaining: number | null;
  details: string;
}

const STATUS_FILTER_OPTIONS = ['All', 'Success', 'Partial', 'Failed'] as const;

function withCacheBust(url: string, ts: number): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}t=${ts}`;
}

function getStatusCategory(status: string): 'Success' | 'Partial' | 'Failed' | 'Other' {
  const s = String(status ?? '').trim().toLowerCase();
  if (s === 'success' || s.startsWith('success')) return 'Success';
  if (s.startsWith('partial')) return 'Partial';
  if (s.startsWith('failed') || s.startsWith('error')) return 'Failed';
  return 'Other';
}

function getStatusPalette(status: string) {
  const category = getStatusCategory(status);
  if (category === 'Success') {
    return { color: '#007867', bg: '#E6F4F1', border: '#B2DFD7' };
  }
  if (category === 'Partial') {
    return { color: '#B76E00', bg: '#FFF5CC', border: '#F2D379' };
  }
  if (category === 'Failed') {
    return { color: '#B71D18', bg: '#FFE9D5', border: '#F9B889' };
  }
  return { color: '#637381', bg: '#F4F6F8', border: '#DFE3E8' };
}

function parsePullsCsv(csvText: string): SepushPullRow[] {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });
  return (parsed.data ?? [])
    .filter((row) => row && row.pulled_at)
    .map((row) => ({
      pulled_at: String(row.pulled_at ?? '').trim(),
      command: String(row.command ?? 'run').trim() || 'run',
      status: String(row.status ?? 'Unknown').trim() || 'Unknown',
      areas_attempted:
        row.areas_attempted !== undefined && row.areas_attempted !== ''
          ? Number(row.areas_attempted)
          : null,
      areas_succeeded:
        row.areas_succeeded !== undefined && row.areas_succeeded !== ''
          ? Number(row.areas_succeeded)
          : null,
      new_notes:
        row.new_notes !== undefined && row.new_notes !== '' ? Number(row.new_notes) : null,
      credits_remaining:
        row.credits_remaining !== undefined && row.credits_remaining !== ''
          ? Number(row.credits_remaining)
          : null,
      details: String(row.details ?? '').trim(),
    }))
    .sort((a, b) => {
      const ta = parseIsoTimestamp(a.pulled_at)?.getTime() ?? 0;
      const tb = parseIsoTimestamp(b.pulled_at)?.getTime() ?? 0;
      return tb - ta;
    });
}

function derivePullsFromRunsCsv(runsCsvText: string): SepushPullRow[] {
  const parsed = Papa.parse<Record<string, string>>(runsCsvText, {
    header: true,
    skipEmptyLines: true,
  });
  const runs = (parsed.data ?? [])
    .filter((r) => r && r.fetched_at)
    .map((r) => ({
      suburb: String(r.suburb ?? '').trim(),
      fetched_at: String(r.fetched_at ?? '').trim(),
      ts: parseIsoTimestamp(r.fetched_at)?.getTime() ?? 0,
    }))
    .filter((r) => r.ts > 0)
    .sort((a, b) => a.ts - b.ts);

  if (runs.length === 0) return [];

  const batches: Array<{
    startTs: number;
    endTs: number;
    pulled_at: string;
    suburbs: Set<string>;
  }> = [];
  const BATCH_GAP_MS = 15 * 60 * 1000;
  let current: (typeof batches)[number] | null = null;

  for (const r of runs) {
    if (!current || r.ts - current.endTs > BATCH_GAP_MS) {
      current = {
        startTs: r.ts,
        endTs: r.ts,
        pulled_at: r.fetched_at,
        suburbs: new Set(r.suburb ? [r.suburb] : []),
      };
      batches.push(current);
    } else {
      current.endTs = r.ts;
      current.pulled_at = r.fetched_at;
      if (r.suburb) current.suburbs.add(r.suburb);
    }
  }

  return batches
    .map((b) => ({
      pulled_at: b.pulled_at,
      command: 'run',
      status: 'Success',
      areas_attempted: b.suburbs.size,
      areas_succeeded: b.suburbs.size,
      new_notes: null,
      credits_remaining: null,
      details: `Derived from runs.csv (${b.suburbs.size} suburbs fetched).`,
    }))
    .sort((a, b) => {
      const ta = parseIsoTimestamp(a.pulled_at)?.getTime() ?? 0;
      const tb = parseIsoTimestamp(b.pulled_at)?.getTime() ?? 0;
      return tb - ta;
    });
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
  Icon: typeof CloudSyncOutlined;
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
                fontSize: { xs: '1.375rem', sm: '1.75rem' },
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

function StatusPill({ status }: { status: string }) {
  const palette = getStatusPalette(status);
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
      {status}
    </Box>
  );
}

export function SepushPullsTab({
  refreshTrigger = 0,
  allNotes = [],
  allRuns = [],
}: {
  refreshTrigger?: number;
  allNotes?: NoteRow[];
  allRuns?: RunRow[];
}) {
  const [rows, setRows] = useState<SepushPullRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [derivedNotice, setDerivedNotice] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [archivedNotes1Yr, setArchivedNotes1Yr] = useState<NoteRow[]>([]);

  useEffect(() => {
    const merged = mergeAllNotesArchive(allNotes);
    setArchivedNotes1Yr(merged);
  }, [allNotes]);

  const exportableNotes1Yr = useMemo(() => {
    const nowMs = Date.now();
    const source = archivedNotes1Yr.length > 0 ? archivedNotes1Yr : allNotes;
    return source.filter((n) => isWithinDays(n.created, ADMIN_RETENTION_DAYS, nowMs));
  }, [archivedNotes1Yr, allNotes]);

  const exportableRuns1Yr = useMemo(() => {
    const nowMs = Date.now();
    return allRuns.filter((r) => isWithinDays(r.fetched_at, ADMIN_RETENTION_DAYS, nowMs));
  }, [allRuns]);

  const exportablePulls1Yr = useMemo(() => {
    const nowMs = Date.now();
    return rows.filter((r) => isWithinDays(r.pulled_at, ADMIN_RETENTION_DAYS, nowMs));
  }, [rows]);

  const fetchPulls = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    setDerivedNotice(false);

    try {
      const ts = Date.now();
      const pullsRes = await fetch(withCacheBust(PULLS_CSV_URL, ts), { cache: 'no-store' });

      if (pullsRes.ok) {
        const text = await pullsRes.text();
        setRows(parsePullsCsv(text));
        return;
      }

      if (pullsRes.status === 404) {
        const runsRes = await fetch(withCacheBust(RUNS_CSV_URL, ts), { cache: 'no-store' });
        if (runsRes.ok) {
          const runsText = await runsRes.text();
          setRows(derivePullsFromRunsCsv(runsText));
          setDerivedNotice(true);
          return;
        }
      }

      throw new Error(`Could not load pulls.csv (HTTP ${pullsRes.status}).`);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to fetch SePush pull history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPulls();
  }, [fetchPulls, refreshTrigger]);

  const summary = useMemo(() => {
    const total = rows.length;
    const successCount = rows.filter((r) => getStatusCategory(r.status) === 'Success').length;
    const attentionCount = rows.filter((r) => {
      const cat = getStatusCategory(r.status);
      return cat === 'Partial' || cat === 'Failed';
    }).length;
    const latest = rows[0] ?? null;

    const latestCategory = latest ? getStatusCategory(latest.status) : 'Other';
    const latestDetailsLower = (latest?.details ?? '').toLowerCase();
    const hasTokenIssue =
      (latest?.credits_remaining !== null &&
        latest?.credits_remaining !== undefined &&
        latest.credits_remaining <= 5) ||
      /\b(token|credit|quota|insufficient|missing|limit|401|403|429)\b/.test(latestDetailsLower);
    const hasLatestError = latestCategory === 'Failed' || latestCategory === 'Partial';

    const latestSuburbsText =
      latest &&
      latest.areas_succeeded !== null &&
      latest.areas_attempted !== null &&
      !Number.isNaN(latest.areas_succeeded) &&
      !Number.isNaN(latest.areas_attempted)
        ? `${latest.areas_succeeded}/${latest.areas_attempted} suburbs`
        : '—';

    const latestDataPulledText = latest
      ? latest.new_notes !== null && !Number.isNaN(latest.new_notes)
        ? `${latest.new_notes} ${latest.new_notes === 1 ? 'note' : 'notes'}`
        : latestSuburbsText
      : 'None yet';

    const latestCreditsText =
      latest && latest.credits_remaining !== null && !Number.isNaN(latest.credits_remaining)
        ? String(latest.credits_remaining)
        : 'Unknown';

    return {
      total,
      successCount,
      attentionCount,
      latest,
      latestDateText: latest ? `${formatJHBDateTime(latest.pulled_at)} SAST` : 'None yet',
      latestStatus: latest ? latest.status : 'Awaiting first pull',
      latestSuburbsText,
      latestDataPulledText,
      latestCreditsText,
      hasTokenIssue,
      hasLatestError,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'All') return rows;
    return rows.filter((r) => getStatusCategory(r.status) === statusFilter);
  }, [rows, statusFilter]);

  const downloadCsv = (filename: string, dataRows: Array<Record<string, unknown>>) => {
    const csv = Papa.unparse(dataRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPullsCsv = () => {
    const source = statusFilter === 'All' ? exportablePulls1Yr : filteredRows;
    const exportRows = source.map((row) => ({
      'Pull Date & Time (SAST)': formatJHBDateTime(row.pulled_at),
      'Pulled At (UTC)': row.pulled_at,
      Status: row.status,
      Command: row.command,
      'Suburbs Attempted': row.areas_attempted ?? '',
      'Suburbs Succeeded': row.areas_succeeded ?? '',
      'New Notes Pulled': row.new_notes ?? '',
      'Tokens / Credits Remaining': row.credits_remaining ?? '',
      Details: row.details,
    }));

    downloadCsv('sepush_api_pulls_1yr.csv', exportRows);
  };

  const handleExportAllNotesCsv = () => {
    const exportRows = exportableNotes1Yr.map((n) => ({
      'Created (SAST)': formatJHBDateTime(n.created),
      'Created (ISO)': n.created,
      'Last Active (SAST)': formatJHBDateTime(n.last_active),
      Suburb: n.suburb,
      Ward: n.ward,
      'Supply Related': n.supply_issue ? 'Yes' : 'No',
      'Source Type': n.source_type,
      Streets: n.streets.join(' | '),
      Infrastructure: n.infrastructure.join(' | '),
      'Report Text': n.body,
    }));
    downloadCsv('sepush_all_reports_1yr.csv', exportRows);
  };

  const handleExportAllRunsCsv = () => {
    const exportRows = exportableRuns1Yr.map((r) => ({
      'Fetched (SAST)': formatJHBDateTime(r.fetched_at),
      'Fetched (ISO)': r.fetched_at,
      Suburb: r.suburb,
      Ward: r.ward,
      Health: r.health,
      'Active Reports': r.current_reports ?? '',
    }));
    downloadCsv('suburb_status_runs_1yr.csv', exportRows);
  };

  if (loading) {
    return (
      <Box
        aria-busy="true"
        aria-label="Loading SePush pull history"
        sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
      >
        <Grid container spacing={2.5}>
          {[0, 1, 2, 3].map((i) => (
            <Grid key={i} size={{ xs: 6, lg: 3 }}>
              <Skeleton variant="rounded" height={116} sx={{ borderRadius: 4 }} />
            </Grid>
          ))}
        </Grid>
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: 4 }} />
      </Box>
    );
  }

  if (fetchError) {
    return (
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
          Unable to load SePush pull history
        </Typography>
        <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
          {fetchError}
        </Typography>
        <Button variant="contained" onClick={fetchPulls} sx={{ mt: 3, minHeight: 44, px: 3 }}>
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {derivedNotice && (
        <Alert severity="info">
          Showing pull timestamps reconstructed from runs.csv because data/pulls.csv has not been
          pushed to GitHub main yet. Once the updated collector runs, every pull with full status
          details and token counts will appear here.
        </Alert>
      )}

      {(summary.hasLatestError || summary.hasTokenIssue) && summary.latest && (
        <Alert severity={summary.hasLatestError ? 'error' : 'warning'}>
          <strong>
            {summary.hasLatestError
              ? `Latest SePush API pull issue (${summary.latest.status})`
              : 'Low SePush API tokens / credits warning'}
            :
          </strong>{' '}
          {summary.latest.details ||
            (summary.latest.credits_remaining !== null
              ? `Credits remaining: ${summary.latest.credits_remaining}.`
              : 'Check GitHub Actions collector logs and SEP_TOKEN secret.')}
        </Alert>
      )}

      <Card component="section" aria-label="1-Year Admin CSV Exports">
        <CardContent
          sx={{
            p: { xs: 2.25, sm: 2.5 },
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: { xs: 'flex-start', md: 'center' },
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
              Admin CSV Exports (Up to 1 Year)
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
              Download complete historical data from the last 365 days — including raw SePush
              community &amp; official reports, suburb health checks, and API pull logs.
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button
              variant="contained"
              size="small"
              startIcon={<DownloadRounded />}
              onClick={handleExportAllNotesCsv}
              disabled={exportableNotes1Yr.length === 0}
              sx={{ minHeight: 38, whiteSpace: 'nowrap' }}
            >
              All SePush Reports ({exportableNotes1Yr.length})
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<DownloadRounded />}
              onClick={handleExportAllRunsCsv}
              disabled={exportableRuns1Yr.length === 0}
              sx={{ minHeight: 38, whiteSpace: 'nowrap' }}
            >
              Suburb Status History ({exportableRuns1Yr.length})
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<DownloadRounded />}
              onClick={handleExportPullsCsv}
              disabled={exportablePulls1Yr.length === 0}
              sx={{ minHeight: 38, whiteSpace: 'nowrap' }}
            >
              Pull Log ({exportablePulls1Yr.length})
            </Button>
          </Box>
        </CardContent>
      </Card>

      <Box component="section" aria-label="SePush pull summary">
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Last SePush API Call"
              value={summary.latestDateText}
              subtitle={`${summary.latestStatus} · command: ${summary.latest?.command ?? '—'}`}
              Icon={ScheduleRounded}
              iconBg="#E6F2FA"
              iconColor="#0068A8"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Data Pulled (Last Call)"
              value={summary.latestDataPulledText}
              subtitle={`${summary.latestSuburbsText} · ${summary.total} total pulls`}
              Icon={CloudSyncOutlined}
              iconBg="#E6F4F1"
              iconColor="#007867"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Tokens / Credits Left"
              value={summary.latestCreditsText}
              subtitle={
                summary.hasTokenIssue
                  ? 'Low or exhausted API tokens'
                  : 'From latest SePush response'
              }
              Icon={KeyRounded}
              iconBg={summary.hasTokenIssue ? '#FFE9D5' : '#FFF5CC'}
              iconColor={summary.hasTokenIssue ? '#C2410C' : '#B76E00'}
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Errors / Low-Token Runs"
              value={summary.attentionCount}
              subtitle={
                summary.total > 0
                  ? `${summary.successCount}/${summary.total} pulls succeeded`
                  : 'No pulls recorded'
              }
              Icon={summary.attentionCount > 0 ? WarningAmberRounded : CheckCircleOutlineRounded}
              iconBg={summary.attentionCount > 0 ? '#FFE9D5' : '#E6F4F1'}
              iconColor={summary.attentionCount > 0 ? '#C2410C' : '#007867'}
            />
          </Grid>
        </Grid>
      </Box>

      <Card component="section" aria-labelledby="sepush-pulls-table-heading">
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
              <Typography id="sepush-pulls-table-heading" variant="h6" sx={{ color: 'text.primary' }}>
                SePush API Pull Log (Admin Only)
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
                Shows exact pull time (SAST), data pulled, remaining tokens, and API errors ·
                ordered newest first
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
              <ToggleButtonGroup
                value={statusFilter}
                exclusive
                size="small"
                onChange={(_, val: string | null) => {
                  if (val !== null) setStatusFilter(val);
                }}
                aria-label="Filter pulls by status"
              >
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <ToggleButton
                    key={opt}
                    value={opt}
                    sx={{ minHeight: 36, px: 1.5, whiteSpace: 'nowrap' }}
                  >
                    {opt}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>

              <Button
                variant="contained"
                size="small"
                color="primary"
                startIcon={<DownloadRounded />}
                onClick={handleExportPullsCsv}
                disabled={filteredRows.length === 0}
                sx={{ minHeight: 36, whiteSpace: 'nowrap' }}
              >
                Export CSV ({filteredRows.length})
              </Button>
            </Box>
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
                  ? 'No SePush pulls recorded yet.'
                  : 'No pulls match the selected status filter.'}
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
              <Table size="small" aria-label="SePush pull history table" sx={{ minWidth: 820 }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: '#F4F6F8' }}>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Pull Date &amp; Time (SAST)
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Command</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Suburbs</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>New Notes</TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Credits Left</TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: 260 }}>Details</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRows.map((row, idx) => {
                    const hasSuburbs =
                      row.areas_succeeded !== null &&
                      !Number.isNaN(row.areas_succeeded) &&
                      row.areas_attempted !== null &&
                      !Number.isNaN(row.areas_attempted);

                    return (
                      <TableRow
                        key={`${row.pulled_at}-${idx}`}
                        hover
                        sx={{ '& td': { verticalAlign: 'middle', py: 1.5 } }}
                      >
                        <TableCell
                          sx={{
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 600,
                          }}
                        >
                          {formatJHBDateTime(row.pulled_at)} SAST
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <StatusPill status={row.status} />
                        </TableCell>
                        <TableCell
                          sx={{
                            whiteSpace: 'nowrap',
                            fontFamily: '"JetBrains Mono", monospace',
                            fontSize: '0.8125rem',
                          }}
                        >
                          {row.command}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {hasSuburbs ? `${row.areas_succeeded} / ${row.areas_attempted}` : '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {row.new_notes !== null && !Number.isNaN(row.new_notes)
                            ? row.new_notes
                            : '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {row.credits_remaining !== null && !Number.isNaN(row.credits_remaining)
                            ? row.credits_remaining
                            : '—'}
                        </TableCell>
                        <TableCell sx={{ wordBreak: 'break-word' }}>
                          {row.details || '—'}
                        </TableCell>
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
