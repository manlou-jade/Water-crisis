import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type { User } from '@supabase/supabase-js';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { ActiveOutageBanner } from './components/ActiveOutageBanner';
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
import {
  computeBannerOutageStates,
  fetchOutageOverrides,
  loadLocalOverrides,
  loadWard124Enabled,
  persistOutageOverride,
  removeOutageOverride,
  saveWard124Enabled,
  type OutageOverrideRecord,
} from './lib/outageBanner';
import { supabase } from './lib/supabase';
import {
  BRUTAL_YELLOW,
  INK_BLACK,
  MANLOU_BLUE,
  MANLOU_LAVENDER,
  MANLOU_SKY,
  MANLOU_VIOLET,
} from './theme';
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
const MANLOU_LOGO_SRC = '/assets/aistudio/image_cda966dd.png';

type DashboardTab = 'overview' | 'supply-map' | 'jw-issues' | 'committee' | 'sepush-pulls';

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
  const [logoFailed, setLogoFailed] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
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

  const [outageOverrides, setOutageOverrides] = useState<Record<string, OutageOverrideRecord>>(
    () => loadLocalOverrides()
  );
  const [ward124Enabled, setWard124Enabled] = useState<boolean>(() => loadWard124Enabled());
  const [supabaseBannerSynced, setSupabaseBannerSynced] = useState<boolean>(false);
  const [needsBannerTableSetup, setNeedsBannerTableSetup] = useState<boolean>(false);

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

  const refreshBannerOverrides = useCallback(async () => {
    const res = await fetchOutageOverrides();
    setOutageOverrides(res.overrides);
    setSupabaseBannerSynced(res.supabaseAvailable);
    if (!res.supabaseAvailable && !res.error) {
      setNeedsBannerTableSetup(true);
    } else {
      setNeedsBannerTableSetup(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(false);
    refreshBannerOverrides();
    const interval = window.setInterval(() => {
      fetchDashboardData(true);
      refreshBannerOverrides();
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [fetchDashboardData, refreshBannerOverrides]);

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

  const handleSaveOutageOverride = useCallback(async (record: OutageOverrideRecord) => {
    setOutageOverrides((prev) => ({ ...prev, [record.suburb]: record }));
    const res = await persistOutageOverride(record);
    setSupabaseBannerSynced(res.syncedToSupabase);
    setNeedsBannerTableSetup(res.needsTableSetup);
    return res;
  }, []);

  const handleRemoveOutageOverride = useCallback(async (suburb: string) => {
    setOutageOverrides((prev) => {
      const next = { ...prev };
      delete next[suburb];
      return next;
    });
    const res = await removeOutageOverride(suburb);
    setSupabaseBannerSynced(res.syncedToSupabase);
    setNeedsBannerTableSetup(res.needsTableSetup);
    return res;
  }, []);

  const handleToggleWard124 = useCallback((enabled: boolean) => {
    setWard124Enabled(enabled);
    saveWard124Enabled(enabled);
  }, []);

  const { activeBannerItems, managedSuburbs } = useMemo(
    () =>
      computeBannerOutageStates({
        runs,
        notes,
        overrides: outageOverrides,
        ward124Enabled,
      }),
    [runs, notes, outageOverrides, ward124Enabled]
  );

  const hasNoDataAtAll = !loading && !fetchError && notes.length === 0 && runs.length === 0;

  const navItems: Array<{ value: DashboardTab; label: string }> = useMemo(
    () => [
      { value: 'overview', label: 'Community Overview' },
      { value: 'supply-map', label: 'Supply Network' },
      { value: 'jw-issues', label: 'JW & City Power Reported Issues' },
      ...(isMember
        ? [
            { value: 'committee' as const, label: 'Committee' },
            { value: 'sepush-pulls' as const, label: 'SePush Pulls' },
          ]
        : []),
    ],
    [isMember]
  );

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
          borderBottom: `2.5px solid ${INK_BLACK}`,
          position: 'relative',
          zIndex: 40,
        }}
      >
        <Container
          maxWidth="lg"
          sx={{
            py: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: { xs: 1.5, md: 3 },
          }}
        >
          {/* Left: Brand */}
          <Box
            component="button"
            type="button"
            onClick={() => setActiveTab('overview')}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1.25,
              border: 0,
              p: 0,
              bgcolor: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              flexShrink: 0,
            }}
          >
            {!logoFailed && (
              <Box
                component="img"
                src={MANLOU_LOGO_SRC}
                alt="Manlou"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                sx={{
                  height: { xs: 24, sm: 28 },
                  width: 'auto',
                  display: 'block',
                  objectFit: 'contain',
                }}
              />
            )}
            <Box
              sx={{
                borderLeft: logoFailed ? 'none' : `2px solid ${INK_BLACK}`,
                pl: logoFailed ? 0 : 1.25,
              }}
            >
              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.05rem', sm: '1.2rem' },
                  lineHeight: 1.1,
                  color: INK_BLACK,
                  whiteSpace: 'nowrap',
                }}
              >
                Water Watch
              </Typography>
            </Box>
          </Box>

          {/* Center: Website Top Navigation (Desktop) */}
          <Box
            component="nav"
            aria-label="Primary website menu"
            sx={{
              display: { xs: 'none', md: 'flex' },
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              minWidth: 0,
            }}
          >
            {navItems.map((item) => {
              const isSelected = activeTab === item.value;
              return (
                <Box
                  key={item.value}
                  component="button"
                  type="button"
                  id={`tab-${item.value}`}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => setActiveTab(item.value)}
                  sx={{
                    border: 0,
                    bgcolor: 'transparent',
                    px: 0.5,
                    py: 1,
                    cursor: 'pointer',
                    position: 'relative',
                    fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                    fontSize: '0.925rem',
                    fontWeight: isSelected ? 800 : 600,
                    color: isSelected ? MANLOU_VIOLET : INK_BLACK,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    borderBottom: isSelected
                      ? `3px solid ${MANLOU_VIOLET}`
                      : '3px solid transparent',
                    transition: 'color 120ms ease, border-color 120ms ease',
                    '&:hover': {
                      color: MANLOU_BLUE,
                      borderBottomColor: isSelected ? MANLOU_VIOLET : INK_BLACK,
                    },
                  }}
                >
                  {item.label}
                </Box>
              );
            })}
          </Box>

          {/* Right: Action */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexShrink: 0 }}>
            <Button
              variant="outlined"
              color="inherit"
              size="small"
              onClick={() => {
                if (activeTab === 'overview' || activeTab === 'supply-map') {
                  fetchDashboardData(true);
                  refreshBannerOverrides();
                } else {
                  setIssuesRefreshTick((t) => t + 1);
                  refreshBannerOverrides();
                }
              }}
              disabled={
                (activeTab === 'overview' || activeTab === 'supply-map') && (loading || refreshing)
              }
              startIcon={<RefreshRounded />}
              sx={{
                minHeight: 38,
                px: 1.5,
                whiteSpace: 'nowrap',
              }}
            >
              {refreshing && (activeTab === 'overview' || activeTab === 'supply-map')
                ? 'Refreshing...'
                : 'Refresh'}
            </Button>

            {user ? (
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                onClick={() => supabase.auth.signOut()}
                startIcon={<LogoutRounded />}
                sx={{ minHeight: 38, px: 1.5, whiteSpace: 'nowrap' }}
              >
                Sign out
              </Button>
            ) : (
              <Button
                variant="contained"
                onClick={() => setLoginDialogOpen(true)}
                startIcon={<LockOutlined />}
                sx={{
                  minHeight: 38,
                  px: 1.75,
                  whiteSpace: 'nowrap',
                  bgcolor: BRUTAL_YELLOW,
                  color: INK_BLACK,
                  '&:hover': {
                    bgcolor: '#FFE433',
                  },
                }}
              >
                Admin Login
              </Button>
            )}
          </Box>
        </Container>

        {/* Mobile / Tablet Top Menu Row */}
        <Box
          component="nav"
          aria-label="Mobile navigation menu"
          sx={{
            display: { xs: 'block', md: 'none' },
            borderTop: `1.5px solid ${INK_BLACK}`,
            bgcolor: '#FFFFFF',
          }}
        >
          <Container
            maxWidth="lg"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              overflowX: 'auto',
              py: 0.5,
            }}
          >
            {navItems.map((item) => {
              const isSelected = activeTab === item.value;
              return (
                <Box
                  key={item.value}
                  component="button"
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => setActiveTab(item.value)}
                  sx={{
                    border: 0,
                    bgcolor: 'transparent',
                    px: 0.5,
                    py: 1,
                    cursor: 'pointer',
                    fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                    fontSize: '0.85rem',
                    fontWeight: isSelected ? 800 : 600,
                    color: isSelected ? MANLOU_VIOLET : INK_BLACK,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    borderBottom: isSelected
                      ? `3px solid ${MANLOU_VIOLET}`
                      : '3px solid transparent',
                  }}
                >
                  {item.label}
                </Box>
              );
            })}
          </Container>
        </Box>
      </Box>

      {user && !memberLoading && !isMember && (
        <Box sx={{ bgcolor: '#FEF3C7', borderBottom: `2px solid ${INK_BLACK}` }}>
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
          <ActiveOutageBanner
            outages={activeBannerItems}
            ward124Enabled={ward124Enabled}
            latestApiFetchedAt={latestFetchedAt}
            loading={loading}
            isAdmin={isAdmin}
            onSelectSuburb={(suburb) => {
              setWardFilter('all');
              handleSelectSuburbFromChart(suburb);
            }}
            onManageBanner={() => {
              setActiveTab('committee');
              setCommitteeSubTab('outage-banner');
            }}
          />
          {isMember && (
            <Box
              sx={{
                bgcolor: MANLOU_LAVENDER,
                borderBottom: `2px solid ${INK_BLACK}`,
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
                  <AdminPanelSettingsOutlined sx={{ color: MANLOU_VIOLET, fontSize: 20 }} />
                  <Typography variant="body2" sx={{ color: INK_BLACK, fontWeight: 700 }}>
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
                  {isAdmin && (
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => {
                        setActiveTab('committee');
                        setCommitteeSubTab('outage-banner');
                      }}
                      sx={{
                        minHeight: 34,
                        bgcolor: BRUTAL_YELLOW,
                        color: INK_BLACK,
                        '&:hover': { bgcolor: '#FFE433' },
                      }}
                    >
                      Live Outage Banner ({activeBannerItems.length})
                    </Button>
                  )}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      setActiveTab('committee');
                      setCommitteeSubTab('weekly-reports');
                    }}
                    sx={{ minHeight: 34 }}
                  >
                    Weekly Reports
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setActiveTab('jw-issues')}
                    sx={{ minHeight: 34 }}
                  >
                    CSV Upload &amp; Issue Manager
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setActiveTab('sepush-pulls')}
                    sx={{ minHeight: 34 }}
                  >
                    SePush API Pulls
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    component="a"
                    href={COMMITTEE_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    startIcon={<FolderOutlined sx={{ fontSize: 17 }} />}
                    endIcon={<OpenInNewRounded sx={{ fontSize: 15 }} />}
                    sx={{ minHeight: 34 }}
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
            <Box
              sx={{
                mb: 2.5,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '1.35rem', sm: '1.65rem' }, color: INK_BLACK }}
              >
                Wards 54 &amp; 55 Community Water Dashboard
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: 'text.secondary',
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {latestFetchedAt
                  ? `Data last updated: ${formatJHBDateTime(latestFetchedAt)} SAST`
                  : 'City of Johannesburg community water reports'}
              </Typography>
            </Box>

        {loading ? (
          <Box
            aria-busy="true"
            aria-label="Loading water reports"
            sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
          >
            <Grid container spacing={2.5}>
              {[0, 1, 2, 3].map((i) => (
                <Grid key={i} size={{ xs: 6, lg: 3 }}>
                  <Skeleton
                    variant="rounded"
                    height={116}
                    sx={{ borderRadius: 3, border: `2px solid ${INK_BLACK}` }}
                  />
                </Grid>
              ))}
            </Grid>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, lg: 6 }}>
                <Skeleton
                  variant="rounded"
                  height={320}
                  sx={{ borderRadius: 3, border: `2px solid ${INK_BLACK}` }}
                />
              </Grid>
              <Grid size={{ xs: 12, lg: 6 }}>
                <Skeleton
                  variant="rounded"
                  height={320}
                  sx={{ borderRadius: 3, border: `2px solid ${INK_BLACK}` }}
                />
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
                borderRadius: 2.5,
                bgcolor: '#FEE2E2',
                border: `2px solid ${INK_BLACK}`,
                color: '#DC2626',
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
                bgcolor: MANLOU_SKY,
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
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 2,
                    bgcolor: MANLOU_BLUE,
                    color: '#FFFFFF',
                    border: `2px solid ${INK_BLACK}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    mt: 0.25,
                  }}
                >
                  <InfoOutlined sx={{ fontSize: 19 }} aria-hidden="true" />
                </Box>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800, color: INK_BLACK }}>
                    Hi, this is how this works
                  </Typography>
                  <Typography variant="body2" sx={{ color: INK_BLACK, mt: 0.5, lineHeight: 1.6 }}>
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
            notes={notes}
            activeBannerItems={activeBannerItems}
            managedSuburbs={managedSuburbs}
            ward124Enabled={ward124Enabled}
            onToggleWard124={handleToggleWard124}
            latestApiFetchedAt={latestFetchedAt}
            needsTableSetup={needsBannerTableSetup}
            supabaseSynced={supabaseBannerSynced}
            onSaveOverride={handleSaveOutageOverride}
            onRemoveOverride={handleRemoveOutageOverride}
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
