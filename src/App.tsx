import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import type { User } from '@supabase/supabase-js';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import CloudSyncOutlined from '@mui/icons-material/CloudSyncOutlined';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import MapOutlined from '@mui/icons-material/MapOutlined';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import WorkspacesOutlined from '@mui/icons-material/WorkspacesOutlined';
import { AdminLoginDialog } from './components/AdminLoginDialog';
import {
  CommitteeWorkspace,
  type CommitteeSubTab,
} from './components/committee/CommitteeWorkspace';
import { FilterBar } from './components/FilterBar';
import { FooterGuide } from './components/FooterGuide';
import { MostAffectedChart } from './components/MostAffectedChart';
import { OfficialOutageAlerts } from './components/OfficialOutageAlerts';
import { ReportedIssuesTab } from './components/ReportedIssuesTab';
import { SepushPullsTab } from './components/SepushPullsTab';
import { SummaryCards } from './components/SummaryCards';
import { SupplyNetworkMapTab } from './components/SupplyNetworkMapTab';
import { TopMentions } from './components/TopMentions';
import { TrendChart } from './components/TrendChart';
import { NOTES_CSV_URL, RUNS_CSV_URL, SUPER_ADMIN_EMAIL } from './config.js';
import { getSampleCsvStrings } from './data/sampleData';
import { COMMITTEE_DRIVE_FOLDER_URL, formatMemberDisplayName } from './lib/committeeUtils';
import { useMember } from './lib/members';
import { supabase } from './lib/supabase';
import type {
  NoteRow,
  RunRow,
  TimeRange,
  TrendGranularity,
  WardFilter,
} from './types/water';
import {
  computeMostAffectedSuburbs,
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

  const [activeTab, setActiveTab] = useState<
    'overview' | 'supply-map' | 'jw-issues' | 'committee' | 'sepush-pulls'
  >('overview');
  const [committeeSubTab, setCommitteeSubTab] = useState<CommitteeSubTab>('my-tasks');
  const [issuesRefreshTick, setIssuesRefreshTick] = useState<number>(0);
  const [user, setUser] = useState<User | null>(null);
  const [loginDialogOpen, setLoginDialogOpen] = useState<boolean>(false);
  const [pendingLoginRedirect, setPendingLoginRedirect] = useState<boolean>(false);
  const { member, loading: memberLoading, error: memberError, isMember, isAdmin } =
    useMember(user);

  const [wardFilter, setWardFilter] = useState<WardFilter>('all');
  const [suburbFilter, setSuburbFilter] = useState<string>('all');
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [supplyOnly, setSupplyOnly] = useState<boolean>(true);
  const [trendGranularity, setTrendGranularity] = useState<TrendGranularity>('daily');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchDashboardData = useCallback(async (isBackground = false) => {
    if (isBackground) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setFetchError(null);

    try {
      const ts = Date.now();
      const [notesRes, runsRes] = await Promise.all([
        fetch(withCacheBust(NOTES_CSV_URL, ts), { cache: 'no-store' }),
        fetch(withCacheBust(RUNS_CSV_URL, ts), { cache: 'no-store' }),
      ]);

      if (notesRes.ok && runsRes.ok) {
        const [notesText, runsText] = await Promise.all([notesRes.text(), runsRes.text()]);
        setNotes(parseNotesCsv(notesText));
        setRuns(parseRunsCsv(runsText));
        setFetchError(null);
      } else {
        console.warn(
          `Remote CSVs unavailable (notes: HTTP ${notesRes.status}, runs: HTTP ${runsRes.status}) — using bundled sample data.`
        );
        const { notesCsv, runsCsv } = getSampleCsvStrings();
        setNotes(parseNotesCsv(notesCsv));
        setRuns(parseRunsCsv(runsCsv));
        setFetchError(null);
      }
    } catch (err) {
      console.warn('Unable to fetch remote CSVs — using bundled sample data.', err);
      const { notesCsv, runsCsv } = getSampleCsvStrings();
      setNotes(parseNotesCsv(notesCsv));
      setRuns(parseRunsCsv(runsCsv));
      setFetchError(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(false);
    const interval = window.setInterval(() => {
      fetchDashboardData(true);
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [fetchDashboardData]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setUser(data?.session?.user ?? null);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        const nextUser = session?.user ?? null;
        setUser(nextUser);
        if (!nextUser) {
          setPendingLoginRedirect(false);
          setActiveTab((prev) =>
            prev === 'committee' || prev === 'sepush-pulls' ? 'overview' : prev
          );
        }
      }
    });
    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    if (!memberLoading && !isMember) {
      setActiveTab((prev) =>
        prev === 'committee' || prev === 'sepush-pulls' ? 'overview' : prev
      );
    }
    if (pendingLoginRedirect && !memberLoading) {
      if (isMember) {
        setActiveTab('committee');
        setCommitteeSubTab('my-tasks');
      }
      setPendingLoginRedirect(false);
    }
  }, [user, memberLoading, isMember, pendingLoginRedirect]);

  const memberHeaderLabel = useMemo(() => {
    if (!user) return '';
    if (member) {
      if (!member.full_name?.trim() && !member.job_title?.trim()) {
        const emailLower = (member.email || user.email || '').trim().toLowerCase();
        if (emailLower === SUPER_ADMIN_EMAIL.trim().toLowerCase()) {
          return `Admin (${member.email || user.email})`;
        }
      }
      return formatMemberDisplayName(member);
    }
    return user.email ?? '';
  }, [user, member]);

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
    const el = document.getElementById('official-alerts');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSelectSuburbFromChart = useCallback((suburb: string) => {
    setSuburbFilter(suburb);
    if (suburb !== 'all') {
      window.setTimeout(() => {
        const el = document.getElementById('official-alerts');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    }
  }, []);

  const hasNoDataAtAll = !loading && !fetchError && notes.length === 0 && runs.length === 0;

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

          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
            <Button
              variant="outlined"
              color="inherit"
              onClick={() => {
                if (activeTab === 'overview' || activeTab === 'supply-map') {
                  fetchDashboardData(true);
                } else {
                  setIssuesRefreshTick((t) => t + 1);
                }
              }}
              disabled={
                (activeTab === 'overview' || activeTab === 'supply-map') && (loading || refreshing)
              }
              startIcon={<RefreshRounded />}
              sx={{
                minHeight: 40,
                borderColor: 'rgba(145, 158, 171, 0.32)',
                color: 'text.primary',
                whiteSpace: 'nowrap',
              }}
            >
              {refreshing && (activeTab === 'overview' || activeTab === 'supply-map')
                ? 'Refreshing...'
                : 'Refresh'}
            </Button>

            {user ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography
                  variant="caption"
                  sx={{
                    color: 'text.secondary',
                    fontWeight: 600,
                    display: { xs: 'none', md: 'inline' },
                  }}
                >
                  {memberHeaderLabel}
                </Typography>
                <Button
                  variant="outlined"
                  color="primary"
                  onClick={() => supabase.auth.signOut()}
                  startIcon={<LogoutRounded />}
                  sx={{ minHeight: 40, whiteSpace: 'nowrap' }}
                >
                  Sign out
                </Button>
              </Box>
            ) : (
              <Button
                variant="contained"
                color="primary"
                onClick={() => setLoginDialogOpen(true)}
                startIcon={<LockOutlined />}
                sx={{ minHeight: 40, whiteSpace: 'nowrap' }}
              >
                Admin Login
              </Button>
            )}
          </Box>
        </Container>

        <Box sx={{ borderTop: '1px solid rgba(145, 158, 171, 0.14)' }}>
          <Container maxWidth="lg">
            <Tabs
              value={activeTab}
              onChange={(
                _,
                nextValue:
                  | 'overview'
                  | 'supply-map'
                  | 'jw-issues'
                  | 'committee'
                  | 'sepush-pulls'
              ) => setActiveTab(nextValue)}
              aria-label="Dashboard sections"
              variant="scrollable"
              scrollButtons="auto"
              sx={{
                minHeight: 44,
                '& .MuiTab-root': {
                  minHeight: 44,
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  px: { xs: 1.5, sm: 2.5 },
                  color: 'text.secondary',
                  '&.Mui-selected': {
                    color: 'primary.main',
                  },
                },
              }}
            >
              <Tab
                label="Community Overview"
                value="overview"
                id="tab-overview"
                aria-controls="panel-overview"
              />
              <Tab
                icon={<MapOutlined sx={{ fontSize: 18 }} />}
                iconPosition="start"
                label="Supply Network Map"
                value="supply-map"
                id="tab-supply-map"
                aria-controls="panel-supply-map"
              />
              <Tab
                label="JW & City Power: Reported Issues"
                value="jw-issues"
                id="tab-jw-issues"
                aria-controls="panel-jw-issues"
              />
              {isMember && (
                <Tab
                  icon={<WorkspacesOutlined sx={{ fontSize: 18 }} />}
                  iconPosition="start"
                  label="Committee Workspace"
                  value="committee"
                  id="tab-committee"
                  aria-controls="panel-committee"
                />
              )}
              {isMember && (
                <Tab
                  icon={<CloudSyncOutlined sx={{ fontSize: 18 }} />}
                  iconPosition="start"
                  label="SePush API Pulls (Admin)"
                  value="sepush-pulls"
                  id="tab-sepush-pulls"
                  aria-controls="panel-sepush-pulls"
                />
              )}
            </Tabs>
          </Container>
        </Box>
      </Box>

      {user && !memberLoading && !isMember && (
        <Box sx={{ bgcolor: '#FFF5CC', borderBottom: '1px solid #F2D379' }}>
          <Container maxWidth="lg" sx={{ py: 1.25 }}>
            <Alert
              severity="warning"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => supabase.auth.signOut()}
                  sx={{ minHeight: 36, whiteSpace: 'nowrap' }}
                >
                  Sign out
                </Button>
              }
              sx={{ py: 0.25 }}
            >
              Your login isn&apos;t set up as a committee member yet. Please contact the committee
              admin.
              {memberError ? ` (${memberError})` : ''}
            </Alert>
          </Container>
        </Box>
      )}

      {activeTab === 'overview' ? (
        <>
          {isMember && (
            <Box
              sx={{
                bgcolor: '#E6F2FA',
                borderBottom: '1px solid #B6DCF2',
              }}
            >
              <Container
                maxWidth="lg"
                sx={{
                  py: 1.25,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AdminPanelSettingsOutlined sx={{ color: '#0068A8', fontSize: 20 }} />
                  <Typography variant="body2" sx={{ color: '#004B7A', fontWeight: 600 }}>
                    Signed in as {memberHeaderLabel}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    onClick={() => {
                      setActiveTab('committee');
                      setCommitteeSubTab('my-tasks');
                    }}
                    sx={{ minHeight: 34 }}
                  >
                    Committee Workspace
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="primary"
                    onClick={() => setActiveTab('jw-issues')}
                    sx={{ minHeight: 34, bgcolor: '#FFFFFF' }}
                  >
                    CSV Upload &amp; Issue Manager
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="primary"
                    onClick={() => setActiveTab('sepush-pulls')}
                    sx={{ minHeight: 34, bgcolor: '#FFFFFF' }}
                  >
                    SePush API Pulls
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="primary"
                    component="a"
                    href={COMMITTEE_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    startIcon={<FolderOutlined sx={{ fontSize: 17 }} />}
                    endIcon={<OpenInNewRounded sx={{ fontSize: 15 }} />}
                    sx={{ minHeight: 34, bgcolor: '#FFFFFF' }}
                  >
                    Committee Google Drive
                  </Button>
                </Box>
              </Container>
            </Box>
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

          <Container
            id="panel-overview"
            role="tabpanel"
            aria-labelledby="tab-overview"
            maxWidth="lg"
            component="main"
            sx={{ flex: 1, py: { xs: 3, sm: 4 } }}
          >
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
        ) : fetchError ? (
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
              Unable to load water reports
            </Typography>
            <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
              {fetchError}
            </Typography>
            <Button
              variant="contained"
              onClick={() => fetchDashboardData(false)}
              sx={{ mt: 3, minHeight: 44, px: 3 }}
            >
              Retry
            </Button>
          </Card>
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
            <Card
              component="section"
              aria-label="How this platform works"
              sx={{
                bgcolor: '#F0F7FC',
                border: '1px solid #B6DCF2',
                boxShadow: 'none',
              }}
            >
              <CardContent
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  '&:last-child': { pb: { xs: 2, sm: 2.5 } },
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 1.5,
                }}
              >
                <InfoOutlined sx={{ color: '#0068A8', fontSize: 22, mt: 0.25, flexShrink: 0 }} />
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#004B7A' }}>
                    Hi, this is how this works
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.primary', mt: 0.5, lineHeight: 1.6 }}>
                    Data is pulled from Eskom SePush. The launch date of this platform is{' '}
                    <strong>2 December 2026</strong>, and historical data could only be collected
                    from <strong>5 days before</strong> launch.
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75, lineHeight: 1.6 }}>
                    Public outage alerts below show only official City of Johannesburg notices from
                    the last 7 days. If you have a fault, report it to{' '}
                    <strong>Joburg Water</strong> or <strong>CoJ City Power</strong>, and share your
                    reference number in the community WhatsApp group or with your councillor.
                  </Typography>
                </Box>
              </CardContent>
            </Card>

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
                  onSelectSuburb={handleSelectSuburbFromChart}
                />
              </Grid>

              <Grid size={{ xs: 12, lg: 6 }}>
                <TrendChart
                  data={trendData}
                  granularity={trendGranularity}
                  onGranularityChange={setTrendGranularity}
                  scopeLabel={trendScopeLabel}
                />
              </Grid>
            </Grid>

            <TopMentions
              streets={topStreets}
              infrastructure={topInfrastructure}
              onFilterByTerm={handleFilterNotesByTerm}
            />

            <OfficialOutageAlerts
              allNotes={notes}
              wardFilter={wardFilter}
              suburbFilter={suburbFilter}
              onClearSuburb={() => setSuburbFilter('all')}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              isAdmin={isMember}
            />
          </Box>
        )}
          </Container>
        </>
      ) : activeTab === 'supply-map' ? (
        <Container
          id="panel-supply-map"
          role="tabpanel"
          aria-labelledby="tab-supply-map"
          maxWidth="lg"
          component="main"
          sx={{ flex: 1, py: { xs: 3, sm: 4 } }}
        >
          <SupplyNetworkMapTab
            onInspectSuburbOverview={(suburb) => {
              setWardFilter('all');
              setSuburbFilter(suburb);
              setActiveTab('overview');
            }}
          />
        </Container>
      ) : activeTab === 'jw-issues' ? (
        <Container
          id="panel-jw-issues"
          role="tabpanel"
          aria-labelledby="tab-jw-issues"
          maxWidth="lg"
          component="main"
          sx={{ flex: 1, py: { xs: 3, sm: 4 } }}
        >
          <ReportedIssuesTab
            refreshTrigger={issuesRefreshTick}
            member={member}
            isMember={isMember}
            isAdmin={isAdmin}
            onOpenAdminLogin={() => setLoginDialogOpen(true)}
          />
        </Container>
      ) : activeTab === 'committee' && isMember && member ? (
        <Container
          id="panel-committee"
          role="tabpanel"
          aria-labelledby="tab-committee"
          maxWidth="lg"
          component="main"
          sx={{ flex: 1, py: { xs: 3, sm: 4 } }}
        >
          <CommitteeWorkspace
            member={member}
            isAdmin={isAdmin}
            subTab={committeeSubTab}
            onSubTabChange={setCommitteeSubTab}
            onNavigateTab={(tab) => setActiveTab(tab)}
            refreshTrigger={issuesRefreshTick}
          />
        </Container>
      ) : activeTab === 'sepush-pulls' && isMember ? (
        <Container
          id="panel-sepush-pulls"
          role="tabpanel"
          aria-labelledby="tab-sepush-pulls"
          maxWidth="lg"
          component="main"
          sx={{ flex: 1, py: { xs: 3, sm: 4 } }}
        >
          <SepushPullsTab
            refreshTrigger={issuesRefreshTick}
            allNotes={notes}
            allRuns={runs}
          />
        </Container>
      ) : null}

      <FooterGuide isAdmin={isMember} showReadingGuide={activeTab !== 'supply-map'} />

      <AdminLoginDialog
        open={loginDialogOpen}
        onClose={() => setLoginDialogOpen(false)}
        onSuccess={() => setPendingLoginRedirect(true)}
      />
    </Box>
  );
}
