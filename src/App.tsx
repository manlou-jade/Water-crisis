import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import { FilterBar } from './components/FilterBar';
import { FooterGuide } from './components/FooterGuide';
import { LatestNotesFeed } from './components/LatestNotesFeed';
import { MostAffectedChart } from './components/MostAffectedChart';
import { RecurringHotspots } from './components/RecurringHotspots';
import { SummaryCards } from './components/SummaryCards';
import { TopMentions } from './components/TopMentions';
import { TrendChart } from './components/TrendChart';
import { NOTES_CSV_URL, RUNS_CSV_URL } from './config.js';
import { getSampleCsvStrings } from './data/sampleData';
import type {
  NoteRow,
  RunRow,
  TimeRange,
  TrendGranularity,
  WardFilter,
} from './types/water';
import {
  computeMostAffectedSuburbs,
  computeRecurringHotspots,
  computeSummaryStats,
  computeTopMentions,
  computeTrendData,
  deduplicateNotes,
  filterNotes,
  getLatestDataTimestamp,
  getLatestSuburbStatuses,
  getSuburbOptions,
  parseNotesCsv,
  parseRunsCsv,
} from './utils/analytics';
import { formatJHBDateTime } from './utils/time';

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

function withCacheBust(url: string, ts: number): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}t=${ts}`;
}

export default function App() {
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSampleData, setIsSampleData] = useState<boolean>(false);

  const [wardFilter, setWardFilter] = useState<WardFilter>('all');
  const [suburbFilter, setSuburbFilter] = useState<string>('all');
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [supplyOnly, setSupplyOnly] = useState<boolean>(true);
  const [trendGranularity, setTrendGranularity] = useState<TrendGranularity>('weekly');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadSampleFallback = useCallback((errorMsg: string | null = null) => {
    const { notesCsv, runsCsv } = getSampleCsvStrings();
    setNotes(parseNotesCsv(notesCsv));
    setRuns(parseRunsCsv(runsCsv));
    setIsSampleData(true);
    setFetchError(errorMsg);
    setLoading(false);
    setRefreshing(false);
  }, []);

  const fetchDashboardData = useCallback(
    async (isBackground = false) => {
      if (isBackground) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const ts = Date.now();
        const [notesRes, runsRes] = await Promise.all([
          fetch(withCacheBust(NOTES_CSV_URL, ts), { cache: 'no-store' }),
          fetch(withCacheBust(RUNS_CSV_URL, ts), { cache: 'no-store' }),
        ]);

        if (!notesRes.ok) {
          throw new Error(`Could not load notes.csv (HTTP ${notesRes.status}).`);
        }
        if (!runsRes.ok) {
          throw new Error(`Could not load runs.csv (HTTP ${runsRes.status}).`);
        }

        const [notesText, runsText] = await Promise.all([notesRes.text(), runsRes.text()]);
        setNotes(parseNotesCsv(notesText));
        setRuns(parseRunsCsv(runsText));
        setIsSampleData(false);
        setFetchError(null);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to fetch community water data.';
        loadSampleFallback(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [loadSampleFallback]
  );

  useEffect(() => {
    fetchDashboardData(false);
    const interval = window.setInterval(() => {
      fetchDashboardData(true);
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [fetchDashboardData]);

  const suburbOptions = useMemo(
    () => getSuburbOptions(notes, runs, wardFilter),
    [notes, runs, wardFilter]
  );

  const handleWardChange = useCallback(
    (nextWard: WardFilter) => {
      setWardFilter(nextWard);
      if (suburbFilter !== 'all') {
        const valid = getSuburbOptions(notes, runs, nextWard);
        if (!valid.includes(suburbFilter)) {
          setSuburbFilter('all');
        }
      }
    },
    [notes, runs, suburbFilter]
  );

  const latestFetchedAt = useMemo(() => getLatestDataTimestamp(runs), [runs]);

  const filteredRawNotes = useMemo(
    () => filterNotes(notes, wardFilter, suburbFilter, timeRange, supplyOnly),
    [notes, wardFilter, suburbFilter, timeRange, supplyOnly]
  );

  const dedupedNotes = useMemo(() => deduplicateNotes(filteredRawNotes), [filteredRawNotes]);

  const suburbStatuses = useMemo(
    () => getLatestSuburbStatuses(runs, wardFilter, suburbFilter),
    [runs, wardFilter, suburbFilter]
  );

  const summaryStats = useMemo(
    () => computeSummaryStats(notes, runs, wardFilter, suburbFilter, timeRange, supplyOnly),
    [notes, runs, wardFilter, suburbFilter, timeRange, supplyOnly]
  );

  const mostAffectedSuburbs = useMemo(
    () => computeMostAffectedSuburbs(notes, wardFilter, timeRange, supplyOnly),
    [notes, wardFilter, timeRange, supplyOnly]
  );

  const trendData = useMemo(
    () => computeTrendData(dedupedNotes, trendGranularity),
    [dedupedNotes, trendGranularity]
  );

  const recurringHotspots = useMemo(
    () => computeRecurringHotspots(notes, runs, wardFilter),
    [notes, runs, wardFilter]
  );

  const topStreets = useMemo(
    () => computeTopMentions(dedupedNotes, 'streets', 10),
    [dedupedNotes]
  );

  const topInfrastructure = useMemo(
    () => computeTopMentions(dedupedNotes, 'infrastructure', 10),
    [dedupedNotes]
  );

  const trendScopeLabel = useMemo(() => {
    if (suburbFilter !== 'all') return suburbFilter;
    if (wardFilter === 'all') return 'All Wards 54 & 55 suburbs';
    return `Ward ${wardFilter}`;
  }, [suburbFilter, wardFilter]);

  const handleFilterNotesByTerm = useCallback((term: string) => {
    setSearchQuery(term);
    const el = document.getElementById('latest-notes');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const hasNoDataAtAll = !loading && !isSampleData && notes.length === 0 && runs.length === 0;

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.default',
      }}
    >
      <Box
        component="header"
        sx={{
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid rgba(145, 158, 171, 0.2)',
        }}
      >
        <Container
          maxWidth="lg"
          sx={{
            py: { xs: 2, sm: 2.5 },
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75 }}>
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 3,
                bgcolor: '#0068A8',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <WaterDropRounded sx={{ fontSize: 24 }} aria-hidden="true" />
            </Box>
            <Box>
              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.25rem', sm: '1.5rem' },
                  lineHeight: 1.25,
                  color: 'text.primary',
                }}
              >
                Water Watch: Wards 54 &amp; 55
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  color: 'text.secondary',
                  mt: 0.25,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {latestFetchedAt
                  ? `Data last updated: ${formatJHBDateTime(latestFetchedAt)} SAST`
                  : 'City of Johannesburg community water reports'}
              </Typography>
            </Box>
          </Box>

          <Button
            variant="outlined"
            color="inherit"
            onClick={() => fetchDashboardData(true)}
            disabled={loading || refreshing}
            startIcon={<RefreshRounded />}
            sx={{
              minHeight: 40,
              borderColor: 'rgba(145, 158, 171, 0.32)',
              color: 'text.primary',
              whiteSpace: 'nowrap',
            }}
          >
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        </Container>
      </Box>

      {isSampleData && (
        <Alert
          severity="warning"
          sx={{
            borderRadius: 0,
            borderBottom: '1px solid #F2D379',
            bgcolor: '#FFF5CC',
            color: '#5D3A00',
            '& .MuiAlert-message': { width: '100%' },
          }}
        >
          <Container
            maxWidth="lg"
            disableGutters
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              <strong>Sample data:</strong>{' '}
              {fetchError
                ? `${fetchError} Showing built-in sample data until live CSV files are available in the repository.`
                : 'Showing built-in sample data.'}
            </Typography>
            <Button
              size="small"
              variant="contained"
              color="warning"
              onClick={() => fetchDashboardData(false)}
              sx={{ minHeight: 34, whiteSpace: 'nowrap' }}
            >
              Retry
            </Button>
          </Container>
        </Alert>
      )}

      <FilterBar
        wardFilter={wardFilter}
        onWardChange={handleWardChange}
        suburbFilter={suburbFilter}
        onSuburbChange={setSuburbFilter}
        suburbOptions={suburbOptions}
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
        supplyOnly={supplyOnly}
        onSupplyOnlyChange={setSupplyOnly}
      />

      <Container maxWidth="lg" component="main" sx={{ flex: 1, py: { xs: 3, sm: 4 } }}>
        {loading ? (
          <Box
            aria-busy="true"
            aria-label="Loading water reports"
            sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
          >
            <Grid container spacing={2.5}>
              {[0, 1, 2, 3].map((i) => (
                <Grid key={i} size={{ xs: 6, lg: 3 }}>
                  <Skeleton variant="rounded" height={116} sx={{ borderRadius: 4 }} />
                </Grid>
              ))}
            </Grid>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, lg: 6 }}>
                <Skeleton variant="rounded" height={320} sx={{ borderRadius: 4 }} />
              </Grid>
              <Grid size={{ xs: 12, lg: 6 }}>
                <Skeleton variant="rounded" height={320} sx={{ borderRadius: 4 }} />
              </Grid>
            </Grid>
          </Box>
        ) : hasNoDataAtAll ? (
          <Card sx={{ maxWidth: 560, mx: 'auto', my: 5, p: 4, textAlign: 'center' }}>
            <Typography variant="h6" sx={{ color: 'text.primary' }}>
              No reports collected yet
            </Typography>
            <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
              The CSV files loaded, but no community reports have been recorded yet. Trends build
              up as days of data accumulate.
            </Typography>
            <Button
              variant="contained"
              onClick={() => fetchDashboardData(false)}
              sx={{ mt: 3, minHeight: 44 }}
            >
              Retry
            </Button>
          </Card>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <SummaryCards
              stats={summaryStats}
              statuses={suburbStatuses}
              supplyOnly={supplyOnly}
              selectedSuburb={suburbFilter}
              onSelectSuburb={setSuburbFilter}
            />

            <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
              <Grid size={{ xs: 12, lg: 6 }}>
                <MostAffectedChart
                  data={mostAffectedSuburbs}
                  selectedSuburb={suburbFilter}
                  onSelectSuburb={setSuburbFilter}
                />
              </Grid>

              <Grid size={{ xs: 12, lg: 6 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <TrendChart
                    data={trendData}
                    granularity={trendGranularity}
                    onGranularityChange={setTrendGranularity}
                    scopeLabel={trendScopeLabel}
                  />
                  <RecurringHotspots
                    hotspots={recurringHotspots}
                    selectedSuburb={suburbFilter}
                    onSelectSuburb={setSuburbFilter}
                  />
                </Box>
              </Grid>
            </Grid>

            <TopMentions
              streets={topStreets}
              infrastructure={topInfrastructure}
              onFilterByTerm={handleFilterNotesByTerm}
            />

            <LatestNotesFeed
              notes={dedupedNotes}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          </Box>
        )}
      </Container>

      <FooterGuide />
    </Box>
  );
}
