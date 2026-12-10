import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Collapse from '@mui/material/Collapse';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import InputLabel from '@mui/material/InputLabel';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import AssessmentOutlined from '@mui/icons-material/AssessmentOutlined';
import AutoGraphRounded from '@mui/icons-material/AutoGraphRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import EmailOutlined from '@mui/icons-material/EmailOutlined';
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import StorageOutlined from '@mui/icons-material/StorageOutlined';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import TrendingFlatRounded from '@mui/icons-material/TrendingFlatRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SUPER_ADMIN_EMAIL } from '../../config.js';
import {
  buildWeeklyReportMailtoUrl,
  buildWeeklySnapshotInput,
  computeWeekOverWeekDelta,
  fetchWeeklyReports,
  formatWeeklyReportPlainText,
  formatWeekRangeLabel,
  getRecentWeekWindows,
  saveWeeklyReportSnapshot,
  WEEKLY_REPORTS_SETUP_SQL,
  type WeeklyReportRecord,
  type WeeklyStreetStat,
  type WeekOverWeekDelta,
} from '../../lib/weeklyReports';
import { BRUTAL_YELLOW, INK_BLACK, MANLOU_VIOLET } from '../../theme';
import type { ReportedIssueRow } from '../../types/committee';
import type { NoteRow } from '../../types/water';
import { formatJHBDateTime } from '../../utils/time';

interface WeeklyReportsPanelProps {
  notes: NoteRow[];
  issues: ReportedIssueRow[];
  ward124Enabled: boolean;
  isAdmin: boolean;
  adminEmail: string;
}

function WoWBadge({ wow, compact = false }: { wow: WeekOverWeekDelta; compact?: boolean }) {
  const palette =
    wow.direction === 'up'
      ? { bg: '#FEE2E2', color: '#991B1B', Icon: TrendingUpRounded }
      : wow.direction === 'down'
        ? { bg: '#BBF7D0', color: '#14532D', Icon: TrendingDownRounded }
        : wow.direction === 'flat'
          ? { bg: '#F5F4F8', color: INK_BLACK, Icon: TrendingFlatRounded }
          : { bg: '#EDE9FE', color: '#4C1D95', Icon: AutoGraphRounded };

  const Icon = palette.Icon;

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        px: compact ? 0.9 : 1.25,
        py: compact ? 0.25 : 0.45,
        borderRadius: 1.5,
        bgcolor: palette.bg,
        color: palette.color,
        border: `1.5px solid ${INK_BLACK}`,
        boxShadow: compact ? 'none' : `2px 2px 0px ${INK_BLACK}`,
        fontSize: compact ? '0.72rem' : '0.8rem',
        fontWeight: 800,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      <Icon sx={{ fontSize: compact ? 14 : 16 }} aria-hidden="true" />
      {wow.label}
    </Box>
  );
}

function KpiTile({
  label,
  value,
  bg,
  color = INK_BLACK,
  subtitle,
}: {
  label: string;
  value: number;
  bg: string;
  color?: string;
  subtitle?: string;
}) {
  return (
    <Box
      sx={{
        p: 1.75,
        borderRadius: 2,
        bgcolor: bg,
        border: `2px solid ${INK_BLACK}`,
        boxShadow: `3px 3px 0px ${INK_BLACK}`,
        height: '100%',
      }}
    >
      <Typography variant="caption" sx={{ color, fontWeight: 700, display: 'block' }}>
        {label}
      </Typography>
      <Typography
        variant="h4"
        sx={{
          mt: 0.4,
          color,
          fontWeight: 800,
          fontVariantNumeric: 'tabular-nums',
          fontSize: { xs: '1.4rem', sm: '1.65rem' },
        }}
      >
        {value}
      </Typography>
      {subtitle && (
        <Typography variant="caption" sx={{ color, opacity: 0.85, fontWeight: 600 }}>
          {subtitle}
        </Typography>
      )}
    </Box>
  );
}

export function WeeklyReportsPanel({
  notes,
  issues,
  ward124Enabled,
  isAdmin,
  adminEmail,
}: WeeklyReportsPanelProps) {
  const [reports, setReports] = useState<WeeklyReportRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [needsTableSetup, setNeedsTableSetup] = useState<boolean>(false);
  const [supabaseAvailable, setSupabaseAvailable] = useState<boolean>(false);
  const [showSqlHelp, setShowSqlHelp] = useState<boolean>(false);
  const [sqlCopied, setSqlCopied] = useState<boolean>(false);
  const [summaryCopied, setSummaryCopied] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    severity: 'success' | 'info' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const weekWindows = useMemo(
    () => getRecentWeekWindows(notes, issues),
    [notes, issues]
  );

  const [selectedWeekStartToGenerate, setSelectedWeekStartToGenerate] = useState<string>(
    () => weekWindows[0]?.week_start ?? ''
  );

  useEffect(() => {
    if (
      weekWindows.length > 0 &&
      !weekWindows.some((w) => w.week_start === selectedWeekStartToGenerate)
    ) {
      setSelectedWeekStartToGenerate(weekWindows[0].week_start);
    }
  }, [weekWindows, selectedWeekStartToGenerate]);

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const autoSeededRef = useRef<boolean>(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    const res = await fetchWeeklyReports();
    setReports(res.reports);
    setSupabaseAvailable(res.supabaseAvailable);
    setNeedsTableSetup(res.needsTableSetup);
    if (res.error) {
      setFeedback({ severity: 'warning', text: res.error });
    }
    setLoading(false);
    return res;
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  // Automated catch-up for completed weeks when Admin opens Weekly Reports and snapshots don't exist yet
  useEffect(() => {
    if (loading || !isAdmin || autoSeededRef.current) return;
    if (notes.length === 0 && issues.length === 0) return;

    const completedWindows = weekWindows.filter((w) => !w.isCurrentWeek).slice(0, 4);
    const wardScope = ward124Enabled ? 'Wards 54, 55 & 124' : 'Wards 54 & 55';
    const missingCompleted = completedWindows.filter((w) => {
      if (reports.some((r) => r.week_start === w.week_start && r.ward_scope === wardScope)) {
        return false;
      }
      const preview = buildWeeklySnapshotInput({
        notes,
        issues,
        weekStart: w.week_start,
        weekEnd: w.week_end,
        ward124Enabled,
      });
      return preview.total_outages > 0;
    });

    if (missingCompleted.length === 0) {
      autoSeededRef.current = true;
      return;
    }

    autoSeededRef.current = true;
    let cancelled = false;
    (async () => {
      for (const win of missingCompleted) {
        if (cancelled) break;
        const input = buildWeeklySnapshotInput({
          notes,
          issues,
          weekStart: win.week_start,
          weekEnd: win.week_end,
          ward124Enabled,
        });
        await saveWeeklyReportSnapshot(input);
      }
      if (!cancelled) {
        await loadReports();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, isAdmin, notes, issues, weekWindows, ward124Enabled, reports, loadReports]);

  useEffect(() => {
    if (reports.length === 0) {
      setSelectedReportId(null);
      return;
    }
    if (!selectedReportId || !reports.some((r) => r.id === selectedReportId)) {
      setSelectedReportId(reports[0].id);
    }
  }, [reports, selectedReportId]);

  const sortedReports = useMemo(
    () =>
      [...reports].sort(
        (a, b) =>
          b.week_start.localeCompare(a.week_start) ||
          b.created_at.localeCompare(a.created_at)
      ),
    [reports]
  );

  const selectedIndex = useMemo(
    () => sortedReports.findIndex((r) => r.id === selectedReportId),
    [sortedReports, selectedReportId]
  );

  const selectedReport =
    selectedIndex >= 0 ? sortedReports[selectedIndex] : sortedReports[0] ?? null;

  const previousReportForSelected = useMemo(() => {
    if (!selectedReport) return null;
    const idx = sortedReports.findIndex((r) => r.id === selectedReport.id);
    if (idx < 0) return null;
    // Match chronologically older snapshot (preferring same ward_scope if present)
    const olderSameScope = sortedReports
      .slice(idx + 1)
      .find((r) => r.ward_scope === selectedReport.ward_scope && r.week_start < selectedReport.week_start);
    if (olderSameScope) return olderSameScope;
    return sortedReports.slice(idx + 1).find((r) => r.week_start < selectedReport.week_start) ?? null;
  }, [sortedReports, selectedReport]);

  const selectedWow = useMemo(
    () =>
      selectedReport
        ? computeWeekOverWeekDelta(selectedReport, previousReportForSelected)
        : null,
    [selectedReport, previousReportForSelected]
  );

  const handleGenerateSnapshotNow = async () => {
    const win =
      weekWindows.find((w) => w.week_start === selectedWeekStartToGenerate) ?? weekWindows[0];
    if (!win) return;

    setGenerating(true);
    setFeedback(null);

    const input = buildWeeklySnapshotInput({
      notes,
      issues,
      weekStart: win.week_start,
      weekEnd: win.week_end,
      ward124Enabled,
    });

    const res = await saveWeeklyReportSnapshot(input);
    setSupabaseAvailable(res.syncedToSupabase);
    setNeedsTableSetup(res.needsTableSetup);

    const refreshed = await loadReports();
    const matched = refreshed.reports.find(
      (r) => r.week_start === res.report.week_start && r.ward_scope === res.report.ward_scope
    );
    if (matched) {
      setSelectedReportId(matched.id);
    }

    if (res.error) {
      setFeedback({ severity: 'warning', text: res.error });
    } else if (res.needsTableSetup) {
      setFeedback({
        severity: 'info',
        text: `Generated snapshot for ${formatWeekRangeLabel(win.week_start, win.week_end)} (${res.report.total_outages} outages) locally. Run the Supabase Setup SQL to store snapshots in weekly_reports.`,
      });
    } else {
      setFeedback({
        severity: 'success',
        text: `Snapshot saved for ${formatWeekRangeLabel(win.week_start, win.week_end)} (${res.report.total_outages} total outages).`,
      });
    }

    setGenerating(false);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(WEEKLY_REPORTS_SETUP_SQL);
      setSqlCopied(true);
      window.setTimeout(() => setSqlCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopySummary = async () => {
    if (!selectedReport || !selectedWow) return;
    try {
      await navigator.clipboard.writeText(formatWeeklyReportPlainText(selectedReport, selectedWow));
      setSummaryCopied(true);
      window.setTimeout(() => setSummaryCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const recipientEmail = adminEmail.trim() || SUPER_ADMIN_EMAIL;
  const mailtoHref =
    selectedReport && selectedWow
      ? buildWeeklyReportMailtoUrl(recipientEmail, selectedReport, selectedWow)
      : '#';

  const repeatStreetsCount = useMemo(
    () =>
      selectedReport
        ? selectedReport.top_streets.filter((s) => s.count >= 3).length
        : 0,
    [selectedReport]
  );

  const suburbChartData = useMemo(
    () => (selectedReport ? selectedReport.top_suburbs.slice(0, 8) : []),
    [selectedReport]
  );

  const streetChartData = useMemo(
    () =>
      selectedReport
        ? selectedReport.top_streets.slice(0, 8).map((s) => ({
            ...s,
            label: s.street.length > 22 ? `${s.street.slice(0, 20)}...` : s.street,
          }))
        : [],
    [selectedReport]
  );

  const infraChartData = useMemo(
    () =>
      selectedReport
        ? selectedReport.top_infrastructure.slice(0, 8).map((inf) => ({
            ...inf,
            label: inf.name.length > 24 ? `${inf.name.slice(0, 22)}...` : inf.name,
          }))
        : [],
    [selectedReport]
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Top Control Card */}
      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            <Box sx={{ maxWidth: 660 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <AssessmentOutlined sx={{ color: MANLOU_VIOLET, fontSize: 24 }} aria-hidden="true" />
                <Typography variant="h6" sx={{ color: INK_BLACK, fontWeight: 800 }}>
                  Weekly Snapshot Reports
                </Typography>
                <Box
                  component="span"
                  sx={{
                    px: 1,
                    py: 0.25,
                    borderRadius: 1.5,
                    bgcolor: supabaseAvailable ? '#BBF7D0' : '#FFD600',
                    color: INK_BLACK,
                    border: `1.5px solid ${INK_BLACK}`,
                    fontSize: '0.72rem',
                    fontWeight: 800,
                  }}
                >
                  {supabaseAvailable ? 'Supabase weekly_reports' : 'Local Preview + SQL Ready'}
                </Box>
              </Box>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                Automated weekly summaries of Water &amp; Electricity outages, repeat streets (3+
                mentions), affected suburbs, and reservoir/tower mentions for{' '}
                <strong>{ward124Enabled ? 'Wards 54, 55 & 124' : 'Wards 54 & 55'}</strong>.
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
              {isAdmin && (
                <>
                  <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 235 } }}>
                    <InputLabel id="weekly-snapshot-window-label">Snapshot Week</InputLabel>
                    <Select
                      labelId="weekly-snapshot-window-label"
                      value={selectedWeekStartToGenerate}
                      label="Snapshot Week"
                      onChange={(e) => setSelectedWeekStartToGenerate(e.target.value)}
                    >
                      {weekWindows.map((w) => (
                        <MenuItem key={w.week_start} value={w.week_start}>
                          {w.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<PlayArrowRounded />}
                    onClick={handleGenerateSnapshotNow}
                    disabled={generating || weekWindows.length === 0}
                    sx={{ minHeight: 40, whiteSpace: 'nowrap' }}
                  >
                    {generating ? 'Generating...' : 'Generate Snapshot Now'}
                  </Button>
                </>
              )}

              <Button
                variant="outlined"
                size="small"
                startIcon={<RefreshRounded />}
                onClick={() => loadReports()}
                disabled={loading}
                sx={{ minHeight: 40 }}
              >
                Refresh
              </Button>

              {isAdmin && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<StorageOutlined />}
                  onClick={() => setShowSqlHelp((v) => !v)}
                  sx={{ minHeight: 40 }}
                >
                  {showSqlHelp ? 'Hide SQL' : 'Supabase SQL'}
                </Button>
              )}
            </Box>
          </Box>

          {feedback && (
            <Alert severity={feedback.severity} sx={{ mt: 2 }} onClose={() => setFeedback(null)}>
              {feedback.text}
            </Alert>
          )}

          {needsTableSetup && (
            <Alert
              severity="info"
              sx={{ mt: 2 }}
              action={
                isAdmin ? (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => setShowSqlHelp((v) => !v)}
                    sx={{ minHeight: 32, whiteSpace: 'nowrap' }}
                  >
                    {showSqlHelp ? 'Hide SQL' : 'View Setup SQL'}
                  </Button>
                ) : undefined
              }
            >
              The <code>weekly_reports</code> Supabase table has not been created yet. Snapshots are
              stored locally in this browser until an Admin runs the setup SQL in Supabase.
            </Alert>
          )}

          <Collapse in={showSqlHelp && isAdmin}>
            <Box
              sx={{
                mt: 2,
                p: 2,
                borderRadius: 2,
                bgcolor: '#18181B',
                color: '#F8FAFC',
                border: `2px solid ${INK_BLACK}`,
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  mb: 1,
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#CBD5E1' }}>
                  Run in Supabase Dashboard → SQL Editor (Table, RLS for admin &amp; wcc_member, and
                  pg_cron schedule)
                </Typography>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<ContentCopyRounded sx={{ fontSize: 15 }} />}
                  onClick={handleCopySql}
                  sx={{
                    minHeight: 30,
                    bgcolor: BRUTAL_YELLOW,
                    color: INK_BLACK,
                    fontSize: '0.75rem',
                    '&:hover': { bgcolor: '#FFE433' },
                  }}
                >
                  {sqlCopied ? 'Copied!' : 'Copy SQL'}
                </Button>
              </Box>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  overflowX: 'auto',
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: '0.74rem',
                  lineHeight: 1.5,
                }}
              >
                {WEEKLY_REPORTS_SETUP_SQL}
              </Box>
            </Box>
          </Collapse>
        </CardContent>
      </Card>

      {/* Main Content: Chronological List + Selected Visual Report */}
      {loading ? (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Skeleton variant="rounded" height={340} sx={{ borderRadius: 3 }} />
          </Grid>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Skeleton variant="rounded" height={480} sx={{ borderRadius: 3 }} />
          </Grid>
        </Grid>
      ) : sortedReports.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="h6" sx={{ color: INK_BLACK, fontWeight: 800 }}>
              No weekly snapshots saved yet
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75, mb: 2.5 }}>
              {isAdmin
                ? 'Click "Generate Snapshot Now" above to create your first weekly outage snapshot.'
                : 'An Admin has not generated a weekly snapshot yet.'}
            </Typography>
            {isAdmin && weekWindows.length > 0 && (
              <Button
                variant="contained"
                color="primary"
                startIcon={<PlayArrowRounded />}
                onClick={handleGenerateSnapshotNow}
                disabled={generating}
              >
                {generating ? 'Generating...' : 'Generate Snapshot Now'}
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
          {/* Chronological Snapshots List (Newest First) */}
          <Grid size={{ xs: 12, lg: 4 }}>
            <Card>
              <Box
                sx={{
                  px: 2,
                  py: 1.5,
                  bgcolor: '#EDE9FE',
                  borderBottom: `2px solid ${INK_BLACK}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: INK_BLACK }}>
                  Saved Snapshots ({sortedReports.length})
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
                  Newest first
                </Typography>
              </Box>
              <List disablePadding sx={{ p: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                {sortedReports.map((rep, idx) => {
                  const isSelected = selectedReport?.id === rep.id;
                  const prevRep =
                    sortedReports
                      .slice(idx + 1)
                      .find(
                        (r) => r.ward_scope === rep.ward_scope && r.week_start < rep.week_start
                      ) ??
                    sortedReports.slice(idx + 1).find((r) => r.week_start < rep.week_start) ??
                    null;
                  const wow = computeWeekOverWeekDelta(rep, prevRep);

                  return (
                    <ListItemButton
                      key={rep.id}
                      selected={isSelected}
                      onClick={() => setSelectedReportId(rep.id)}
                      sx={{
                        borderRadius: 2,
                        p: 1.5,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        gap: 0.75,
                        border: isSelected ? `2px solid ${INK_BLACK}` : '2px solid #E2E8F0',
                        bgcolor: isSelected ? '#EDE9FE' : '#FFFFFF',
                        boxShadow: isSelected ? `3px 3px 0px ${INK_BLACK}` : 'none',
                        '&.Mui-selected': {
                          bgcolor: '#EDE9FE',
                          '&:hover': { bgcolor: '#DDD6FE' },
                        },
                      }}
                    >
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                        }}
                      >
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 800, color: INK_BLACK, lineHeight: 1.25 }}
                        >
                          {formatWeekRangeLabel(rep.week_start, rep.week_end)}
                        </Typography>
                        <Box
                          component="span"
                          sx={{
                            px: 0.9,
                            py: 0.15,
                            borderRadius: 1,
                            bgcolor: BRUTAL_YELLOW,
                            color: INK_BLACK,
                            border: `1.5px solid ${INK_BLACK}`,
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {rep.total_outages} outages
                        </Box>
                      </Box>

                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 0.75,
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{ color: 'text.secondary', fontWeight: 600 }}
                        >
                          {rep.ward_scope} · W:{rep.water_count} · E:{rep.electricity_count}
                        </Typography>
                        <WoWBadge wow={wow} compact />
                      </Box>
                    </ListItemButton>
                  );
                })}
              </List>
            </Card>
          </Grid>

          {/* Visual Report Detail View */}
          {selectedReport && selectedWow && (
            <Grid size={{ xs: 12, lg: 8 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                {/* Report Header + Action Bar */}
                <Card>
                  <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 1.5,
                        mb: 2,
                      }}
                    >
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="h5" sx={{ color: INK_BLACK, fontWeight: 800 }}>
                            {formatWeekRangeLabel(selectedReport.week_start, selectedReport.week_end)}
                          </Typography>
                          <WoWBadge wow={selectedWow} />
                        </Box>
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                            mt: 0.5,
                            color: 'text.secondary',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          Scope: {selectedReport.ward_scope} · Window: {selectedReport.week_start} to{' '}
                          {selectedReport.week_end} · Generated{' '}
                          {formatJHBDateTime(selectedReport.created_at)} SAST
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        <Button
                          variant="contained"
                          size="small"
                          component="a"
                          href={mailtoHref}
                          startIcon={<EmailOutlined />}
                          sx={{
                            minHeight: 38,
                            bgcolor: BRUTAL_YELLOW,
                            color: INK_BLACK,
                            whiteSpace: 'nowrap',
                            '&:hover': { bgcolor: '#FFE433' },
                          }}
                        >
                          Email Report to Admin
                        </Button>
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<ContentCopyRounded />}
                          onClick={handleCopySummary}
                          sx={{ minHeight: 38, whiteSpace: 'nowrap' }}
                        >
                          {summaryCopied ? 'Copied!' : 'Copy Summary'}
                        </Button>
                      </Box>
                    </Box>

                    <Grid container spacing={1.5}>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <KpiTile
                          label="Total Outages"
                          value={selectedReport.total_outages}
                          bg="#EDE9FE"
                        />
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <KpiTile
                          label="Water Outages"
                          value={selectedReport.water_count}
                          bg="#DBEAFE"
                          subtitle="Incl. combined"
                        />
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <KpiTile
                          label="Electricity Outages"
                          value={selectedReport.electricity_count}
                          bg="#FEF9C3"
                          subtitle="City Power / Power"
                        />
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <KpiTile
                          label="Streets Hit 3+ Times"
                          value={repeatStreetsCount}
                          bg={repeatStreetsCount > 0 ? '#FEE2E2' : '#F5F4F8'}
                          color={repeatStreetsCount > 0 ? '#991B1B' : INK_BLACK}
                          subtitle="Repeat hotspots"
                        />
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>

                {/* Most Mentioned Streets (Chart + Highlighted Table for 3+ mentions) */}
                <Card>
                  <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        mb: 2,
                      }}
                    >
                      <Box>
                        <Typography variant="h6" sx={{ color: INK_BLACK, fontWeight: 800 }}>
                          Most Mentioned Streets
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          Streets mentioned <strong>3+ times</strong> during the week are highlighted
                          as repeat hotspots.
                        </Typography>
                      </Box>
                      {repeatStreetsCount > 0 && (
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            px: 1.1,
                            py: 0.35,
                            borderRadius: 1.5,
                            bgcolor: '#DC2626',
                            color: '#FFFFFF',
                            border: `1.5px solid ${INK_BLACK}`,
                            fontSize: '0.75rem',
                            fontWeight: 800,
                          }}
                        >
                          <LocalFireDepartmentRounded sx={{ fontSize: 15 }} aria-hidden="true" />
                          {repeatStreetsCount} repeat {repeatStreetsCount === 1 ? 'street' : 'streets'} (3+)
                        </Box>
                      )}
                    </Box>

                    {selectedReport.top_streets.length === 0 ? (
                      <Typography
                        variant="body2"
                        sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}
                      >
                        No specific street names were recorded during this week.
                      </Typography>
                    ) : (
                      <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <Box
                            sx={{
                              width: '100%',
                              height: Math.max(200, streetChartData.length * 34 + 32),
                            }}
                          >
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={streetChartData}
                                layout="vertical"
                                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#CBD5E1" />
                                <XAxis
                                  type="number"
                                  allowDecimals={false}
                                  tick={{ fill: INK_BLACK, fontSize: 12, fontWeight: 600 }}
                                  axisLine={{ stroke: INK_BLACK, strokeWidth: 2 }}
                                  tickLine={false}
                                />
                                <YAxis
                                  type="category"
                                  dataKey="label"
                                  width={132}
                                  tick={{ fill: INK_BLACK, fontSize: 11.5, fontWeight: 600 }}
                                  axisLine={{ stroke: INK_BLACK, strokeWidth: 2 }}
                                  tickLine={false}
                                />
                                <Tooltip
                                  content={({ active, payload }) => {
                                    if (!active || !payload?.length) return null;
                                    const row = payload[0].payload as WeeklyStreetStat;
                                    return (
                                      <Box
                                        sx={{
                                          bgcolor: '#FFFFFF',
                                          border: `2px solid ${INK_BLACK}`,
                                          borderRadius: 2,
                                          px: 1.5,
                                          py: 1,
                                          boxShadow: `3px 3px 0px ${INK_BLACK}`,
                                        }}
                                      >
                                        <Typography variant="caption" sx={{ fontWeight: 800, display: 'block' }}>
                                          {row.street}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                          {row.suburb} · {row.count}{' '}
                                          {row.count === 1 ? 'mention' : 'mentions'}
                                        </Typography>
                                      </Box>
                                    );
                                  }}
                                />
                                <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22}>
                                  {streetChartData.map((entry) => (
                                    <Cell
                                      key={entry.street}
                                      fill={entry.count >= 3 ? '#DC2626' : '#2563EB'}
                                      stroke={INK_BLACK}
                                      strokeWidth={1.5}
                                    />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </Box>
                        </Grid>

                        <Grid size={{ xs: 12, md: 6 }}>
                          <TableContainer
                            sx={{
                              borderRadius: 2,
                              border: `2px solid ${INK_BLACK}`,
                              maxHeight: 320,
                            }}
                          >
                            <Table size="small" stickyHeader aria-label="Weekly most mentioned streets">
                              <TableHead>
                                <TableRow sx={{ '& th': { bgcolor: '#EDE9FE', fontWeight: 800 } }}>
                                  <TableCell>Street</TableCell>
                                  <TableCell>Suburb</TableCell>
                                  <TableCell align="right">Mentions</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {selectedReport.top_streets.map((row) => {
                                  const isRepeat = row.count >= 3;
                                  return (
                                    <TableRow
                                      key={`${row.street}-${row.suburb}`}
                                      sx={{
                                        bgcolor: isRepeat ? '#FEE2E2' : '#FFFFFF',
                                        '& td': { py: 1 },
                                      }}
                                    >
                                      <TableCell sx={{ fontWeight: isRepeat ? 800 : 600 }}>
                                        <Box
                                          sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 0.75,
                                            flexWrap: 'wrap',
                                          }}
                                        >
                                          <span>{row.street}</span>
                                          {isRepeat && (
                                            <Box
                                              component="span"
                                              sx={{
                                                px: 0.75,
                                                py: 0.1,
                                                borderRadius: 1,
                                                bgcolor: '#DC2626',
                                                color: '#FFFFFF',
                                                border: `1px solid ${INK_BLACK}`,
                                                fontSize: '0.68rem',
                                                fontWeight: 800,
                                                whiteSpace: 'nowrap',
                                              }}
                                            >
                                              3+ Hit
                                            </Box>
                                          )}
                                        </Box>
                                      </TableCell>
                                      <TableCell sx={{ color: 'text.secondary' }}>{row.suburb}</TableCell>
                                      <TableCell
                                        align="right"
                                        sx={{
                                          fontWeight: 800,
                                          fontVariantNumeric: 'tabular-nums',
                                          color: isRepeat ? '#991B1B' : INK_BLACK,
                                        }}
                                      >
                                        {row.count}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </TableContainer>
                        </Grid>
                      </Grid>
                    )}
                  </CardContent>
                </Card>

                {/* Most Affected Suburbs */}
                <Card>
                  <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                    <Typography variant="h6" sx={{ color: INK_BLACK, fontWeight: 800, mb: 0.25 }}>
                      Most Affected Suburbs
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                      Unique outage and supply reports per suburb for the selected week.
                    </Typography>

                    {selectedReport.top_suburbs.length === 0 ? (
                      <Typography
                        variant="body2"
                        sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}
                      >
                        No affected suburbs recorded during this week.
                      </Typography>
                    ) : (
                      <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <Box
                            sx={{
                              width: '100%',
                              height: Math.max(200, suburbChartData.length * 34 + 32),
                            }}
                          >
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={suburbChartData}
                                layout="vertical"
                                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#CBD5E1" />
                                <XAxis
                                  type="number"
                                  allowDecimals={false}
                                  tick={{ fill: INK_BLACK, fontSize: 12, fontWeight: 600 }}
                                  axisLine={{ stroke: INK_BLACK, strokeWidth: 2 }}
                                  tickLine={false}
                                />
                                <YAxis
                                  type="category"
                                  dataKey="suburb"
                                  width={126}
                                  tick={{ fill: INK_BLACK, fontSize: 11.5, fontWeight: 600 }}
                                  axisLine={{ stroke: INK_BLACK, strokeWidth: 2 }}
                                  tickLine={false}
                                />
                                <Tooltip
                                  content={({ active, payload }) => {
                                    if (!active || !payload?.length) return null;
                                    const row = payload[0].payload as {
                                      suburb: string;
                                      ward: string;
                                      count: number;
                                    };
                                    return (
                                      <Box
                                        sx={{
                                          bgcolor: '#FFFFFF',
                                          border: `2px solid ${INK_BLACK}`,
                                          borderRadius: 2,
                                          px: 1.5,
                                          py: 1,
                                          boxShadow: `3px 3px 0px ${INK_BLACK}`,
                                        }}
                                      >
                                        <Typography variant="caption" sx={{ fontWeight: 800, display: 'block' }}>
                                          {row.suburb} (Ward {row.ward})
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                          {row.count} {row.count === 1 ? 'report' : 'reports'}
                                        </Typography>
                                      </Box>
                                    );
                                  }}
                                />
                                <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22}>
                                  {suburbChartData.map((entry) => (
                                    <Cell
                                      key={entry.suburb}
                                      fill={MANLOU_VIOLET}
                                      stroke={INK_BLACK}
                                      strokeWidth={1.5}
                                    />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </Box>
                        </Grid>

                        <Grid size={{ xs: 12, md: 6 }}>
                          <TableContainer
                            sx={{
                              borderRadius: 2,
                              border: `2px solid ${INK_BLACK}`,
                              maxHeight: 320,
                            }}
                          >
                            <Table size="small" stickyHeader aria-label="Weekly most affected suburbs">
                              <TableHead>
                                <TableRow sx={{ '& th': { bgcolor: '#EDE9FE', fontWeight: 800 } }}>
                                  <TableCell>Suburb</TableCell>
                                  <TableCell>Ward</TableCell>
                                  <TableCell align="right">Reports</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {selectedReport.top_suburbs.map((row) => (
                                  <TableRow key={row.suburb} hover sx={{ '& td': { py: 1 } }}>
                                    <TableCell sx={{ fontWeight: 700 }}>{row.suburb}</TableCell>
                                    <TableCell sx={{ color: 'text.secondary' }}>W{row.ward}</TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
                                    >
                                      {row.count}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </TableContainer>
                        </Grid>
                      </Grid>
                    )}
                  </CardContent>
                </Card>

                {/* Most Mentioned Reservoirs & Towers */}
                <Card>
                  <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        mb: 2,
                      }}
                    >
                      <Box>
                        <Typography variant="h6" sx={{ color: INK_BLACK, fontWeight: 800 }}>
                          Most Mentioned Reservoirs &amp; Towers
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          Infrastructure facilities referenced in resident and utility updates.
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.4,
                            px: 0.9,
                            py: 0.25,
                            borderRadius: 1.25,
                            bgcolor: '#DBEAFE',
                            border: `1.5px solid ${INK_BLACK}`,
                            fontSize: '0.72rem',
                            fontWeight: 800,
                          }}
                        >
                          <WaterDropRounded sx={{ fontSize: 13, color: '#2563EB' }} aria-hidden="true" />
                          Water: {selectedReport.water_count}
                        </Box>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.4,
                            px: 0.9,
                            py: 0.25,
                            borderRadius: 1.25,
                            bgcolor: '#FEF9C3',
                            border: `1.5px solid ${INK_BLACK}`,
                            fontSize: '0.72rem',
                            fontWeight: 800,
                          }}
                        >
                          <BoltRounded sx={{ fontSize: 13, color: '#B45309' }} aria-hidden="true" />
                          Power: {selectedReport.electricity_count}
                        </Box>
                      </Box>
                    </Box>

                    {selectedReport.top_infrastructure.length === 0 ? (
                      <Typography
                        variant="body2"
                        sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}
                      >
                        No reservoirs, towers, or substations were named during this week.
                      </Typography>
                    ) : (
                      <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <Box
                            sx={{
                              width: '100%',
                              height: Math.max(180, infraChartData.length * 36 + 32),
                            }}
                          >
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={infraChartData}
                                layout="vertical"
                                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#CBD5E1" />
                                <XAxis
                                  type="number"
                                  allowDecimals={false}
                                  tick={{ fill: INK_BLACK, fontSize: 12, fontWeight: 600 }}
                                  axisLine={{ stroke: INK_BLACK, strokeWidth: 2 }}
                                  tickLine={false}
                                />
                                <YAxis
                                  type="category"
                                  dataKey="label"
                                  width={142}
                                  tick={{ fill: INK_BLACK, fontSize: 11.5, fontWeight: 600 }}
                                  axisLine={{ stroke: INK_BLACK, strokeWidth: 2 }}
                                  tickLine={false}
                                />
                                <Tooltip
                                  content={({ active, payload }) => {
                                    if (!active || !payload?.length) return null;
                                    const row = payload[0].payload as { name: string; count: number };
                                    return (
                                      <Box
                                        sx={{
                                          bgcolor: '#FFFFFF',
                                          border: `2px solid ${INK_BLACK}`,
                                          borderRadius: 2,
                                          px: 1.5,
                                          py: 1,
                                          boxShadow: `3px 3px 0px ${INK_BLACK}`,
                                        }}
                                      >
                                        <Typography variant="caption" sx={{ fontWeight: 800, display: 'block' }}>
                                          {row.name}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                          {row.count} {row.count === 1 ? 'mention' : 'mentions'}
                                        </Typography>
                                      </Box>
                                    );
                                  }}
                                />
                                <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22}>
                                  {infraChartData.map((entry) => (
                                    <Cell
                                      key={entry.name}
                                      fill="#0EA5E9"
                                      stroke={INK_BLACK}
                                      strokeWidth={1.5}
                                    />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </Box>
                        </Grid>

                        <Grid size={{ xs: 12, md: 6 }}>
                          <TableContainer
                            sx={{
                              borderRadius: 2,
                              border: `2px solid ${INK_BLACK}`,
                              maxHeight: 320,
                            }}
                          >
                            <Table
                              size="small"
                              stickyHeader
                              aria-label="Weekly most mentioned reservoirs and towers"
                            >
                              <TableHead>
                                <TableRow sx={{ '& th': { bgcolor: '#EDE9FE', fontWeight: 800 } }}>
                                  <TableCell>Reservoir / Tower / Substation</TableCell>
                                  <TableCell align="right">Mentions</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {selectedReport.top_infrastructure.map((row) => (
                                  <TableRow key={row.name} hover sx={{ '& td': { py: 1 } }}>
                                    <TableCell sx={{ fontWeight: 700 }}>{row.name}</TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
                                    >
                                      {row.count}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </TableContainer>
                        </Grid>
                      </Grid>
                    )}
                  </CardContent>
                </Card>
              </Box>
            </Grid>
          )}
        </Grid>
      )}
    </Box>
  );
}
