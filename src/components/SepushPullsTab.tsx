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
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { PULLS_CSV_URL, RUNS_CSV_URL } from '../config.js';
import { formatJHBDateTime, parseIsoTimestamp } from '../utils/time';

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

export function SepushPullsTab({ refreshTrigger = 0 }: { refreshTrigger?: number }) {
  const [rows, setRows] = useState<SepushPullRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [derivedNotice, setDerivedNotice] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('All');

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

    return {
      total,
      successCount,
      attentionCount,
      latestDateText: latest ? formatJHBDateTime(latest.pulled_at) : 'None yet',
      latestStatus: latest ? latest.status : 'Awaiting first pull',
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'All') return rows;
    return rows.filter((r) => getStatusCategory(r.status) === statusFilter);
  }, [rows, statusFilter]);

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
          details will appear here.
        </Alert>
      )}

      <Box component="section" aria-label="SePush pull summary">
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Total Pulls"
              value={summary.total}
              subtitle="Recorded SePush runs"
              Icon={CloudSyncOutlined}
              iconBg="#E6F2FA"
              iconColor="#0068A8"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Latest Pull (SAST)"
              value={summary.latestDateText}
              subtitle={summary.latestStatus}
              Icon={ScheduleRounded}
              iconBg="#FFF5CC"
              iconColor="#B76E00"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Successful Pulls"
              value={summary.successCount}
              subtitle={
                summary.total > 0
                  ? `${Math.round((summary.successCount / summary.total) * 100)}% success rate`
                  : 'No pulls recorded'
              }
              Icon={CheckCircleOutlineRounded}
              iconBg="#E6F4F1"
              iconColor="#007867"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <StatCard
              title="Partial / Failed"
              value={summary.attentionCount}
              subtitle="Credit limits or API errors"
              Icon={WarningAmberRounded}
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
                SePush Pull Log
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
                Scheduled daily at 12:00 midday SAST (10:00 UTC) · ordered newest first
              </Typography>
            </Box>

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
