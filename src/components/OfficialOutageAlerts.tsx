import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import type { DeduplicatedNote, NoteRow, WardFilter } from '../types/water';
import {
  filterOfficialOutageAlerts,
  formatWardLabel,
  getOutageUtilityType,
} from '../utils/analytics';
import { formatJHBDateTime, parseIsoTimestamp } from '../utils/time';

interface OfficialOutageAlertsProps {
  allNotes: NoteRow[];
  wardFilter: WardFilter;
  suburbFilter: string;
  onClearSuburb?: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isAdmin: boolean;
}

const ARCHIVE_STORAGE_KEY = 'waterwatch_official_coj_archive_v1';
const PUBLIC_RETENTION_DAYS = 7;
const ADMIN_RETENTION_DAYS = 365;
const PUBLIC_MAX_ITEMS = 10;

function isWithinDays(isoString: string, days: number, nowMs: number = Date.now()): boolean {
  const dt = parseIsoTimestamp(isoString);
  if (!dt) return false;
  return dt.getTime() >= nowMs - days * 86400000;
}

function mergeIntoArchive(incoming: DeduplicatedNote[]): DeduplicatedNote[] {
  let existing: DeduplicatedNote[] = [];
  try {
    const raw = window.localStorage.getItem(ARCHIVE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed as DeduplicatedNote[];
      }
    }
  } catch {
    existing = [];
  }

  const nowMs = Date.now();
  const byKey = new Map<string, DeduplicatedNote>();
  for (const item of existing) {
    if (item && item.key && isWithinDays(item.created, ADMIN_RETENTION_DAYS, nowMs)) {
      byKey.set(item.key, item);
    }
  }
  for (const item of incoming) {
    if (item && item.key && isWithinDays(item.created, ADMIN_RETENTION_DAYS, nowMs)) {
      byKey.set(item.key, item);
    }
  }

  const merged = Array.from(byKey.values()).sort((a, b) => {
    const ta = parseIsoTimestamp(a.created)?.getTime() ?? 0;
    const tb = parseIsoTimestamp(b.created)?.getTime() ?? 0;
    return tb - ta;
  });

  try {
    window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors cleanly
  }

  return merged;
}

function getUtilityBadgeStyle(utility: ReturnType<typeof getOutageUtilityType>) {
  if (utility === 'Electricity') {
    return { color: '#B76E00', bg: '#FFF5CC', border: '#F2D379' };
  }
  if (utility === 'Water & Electricity') {
    return { color: '#007867', bg: '#E6F4F1', border: '#B2DFD7' };
  }
  return { color: '#004B7A', bg: '#E6F2FA', border: '#B6DCF2' };
}

export function OfficialOutageAlerts({
  allNotes,
  wardFilter,
  suburbFilter,
  onClearSuburb,
  searchQuery,
  onSearchChange,
  isAdmin,
}: OfficialOutageAlertsProps) {
  const [adminScope, setAdminScope] = useState<'archive' | '7d'>('archive');
  const [utilityFilter, setUtilityFilter] = useState<'All' | 'Water' | 'Electricity'>('All');
  const [archivedOfficialAll, setArchivedOfficialAll] = useState<DeduplicatedNote[]>([]);

  // All official CoJ alerts across entire fetched dataset (unfiltered by ward/suburb for archive)
  const fetchedOfficialAll = useMemo(
    () => filterOfficialOutageAlerts(allNotes, 'all', 'all', null),
    [allNotes]
  );

  // Sync fetched official alerts into admin persistent archive in localStorage
  useEffect(() => {
    if (fetchedOfficialAll.length === 0) return;
    const merged = mergeIntoArchive(fetchedOfficialAll);
    setArchivedOfficialAll(merged);
  }, [fetchedOfficialAll]);

  // Public 7-day official alerts matching current ward/suburb filters
  const publicAlerts7d = useMemo(
    () => filterOfficialOutageAlerts(allNotes, wardFilter, suburbFilter, PUBLIC_RETENTION_DAYS),
    [allNotes, wardFilter, suburbFilter]
  );

  // Admin 1-year archive official alerts matching current ward/suburb filters
  const adminAlertsArchive = useMemo(() => {
    const base = archivedOfficialAll.length > 0 ? archivedOfficialAll : fetchedOfficialAll;
    const nowMs = Date.now();
    return base.filter((note) => {
      if (!isWithinDays(note.created, ADMIN_RETENTION_DAYS, nowMs)) return false;
      if (wardFilter !== 'all') {
        const matchesW = note.wards.some((w) =>
          w
            .split('/')
            .map((p) => p.trim())
            .includes(wardFilter)
        );
        if (!matchesW) return false;
      }
      if (suburbFilter !== 'all') {
        const lowerSuburb = suburbFilter.toLowerCase();
        const matchesSuburb =
          note.suburbs.includes(suburbFilter) || note.body.toLowerCase().includes(lowerSuburb);
        if (!matchesSuburb) return false;
      }
      return true;
    });
  }, [archivedOfficialAll, fetchedOfficialAll, wardFilter, suburbFilter]);

  const activeAlerts = isAdmin && adminScope === 'archive' ? adminAlertsArchive : publicAlerts7d;

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeAlerts.filter((n) => {
      const utility = getOutageUtilityType(n.body);
      if (utilityFilter === 'Water' && utility === 'Electricity') return false;
      if (utilityFilter === 'Electricity' && utility === 'Water') return false;

      if (!q) return true;
      return (
        n.body.toLowerCase().includes(q) ||
        n.suburbs.some((s) => s.toLowerCase().includes(q)) ||
        n.streets.some((s) => s.toLowerCase().includes(q)) ||
        n.infrastructure.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [activeAlerts, utilityFilter, searchQuery]);

  // Keep public view concise (no endless scrolling)
  const displayedAlerts = isAdmin ? filteredAlerts : filteredAlerts.slice(0, PUBLIC_MAX_ITEMS);

  const exportableOfficialNotices = useMemo(() => {
    const source = archivedOfficialAll.length > 0 ? archivedOfficialAll : fetchedOfficialAll;
    const nowMs = Date.now();
    return source.filter((note) => isWithinDays(note.created, ADMIN_RETENTION_DAYS, nowMs));
  }, [archivedOfficialAll, fetchedOfficialAll]);

  const handleExportOfficialCsv = () => {
    const rows = exportableOfficialNotices.map((note) => ({
      'Date & Time (SAST)': formatJHBDateTime(note.created),
      'ISO Timestamp': note.created,
      Suburbs: note.suburbs.join(', '),
      Wards: note.wards.join(', '),
      'Utility Type': getOutageUtilityType(note.body),
      Streets: note.streets.join(' | '),
      Infrastructure: note.infrastructure.join(' | '),
      'Official Notice': note.body,
      'Source Type': note.source_type,
    }));

    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'official_coj_outage_notices_1yr.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Card id="official-alerts" component="section" aria-labelledby="official-alerts-heading">
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: { xs: 'stretch', md: 'center' },
            justifyContent: 'space-between',
            gap: 2,
            mb: 2,
          }}
        >
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AccountBalanceOutlined sx={{ color: '#0068A8', fontSize: 22 }} aria-hidden="true" />
              <Typography id="official-alerts-heading" variant="h6" sx={{ color: 'text.primary' }}>
                Official City of Johannesburg Outage Alerts
              </Typography>
            </Box>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.35 }}>
              Only 7 days of data is visible
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
            {isAdmin && (
              <>
                <ToggleButtonGroup
                  value={adminScope}
                  exclusive
                  size="small"
                  onChange={(_, val: 'archive' | '7d' | null) => {
                    if (val) setAdminScope(val);
                  }}
                  aria-label="Official alerts retention scope"
                >
                  <ToggleButton value="archive" sx={{ minHeight: 38, px: 1.5 }}>
                    1-Year Archive ({adminAlertsArchive.length})
                  </ToggleButton>
                  <ToggleButton value="7d" sx={{ minHeight: 38, px: 1.5 }}>
                    Last 7 Days ({publicAlerts7d.length})
                  </ToggleButton>
                </ToggleButtonGroup>

                <Button
                  variant="contained"
                  size="small"
                  color="primary"
                  startIcon={<DownloadRounded />}
                  onClick={handleExportOfficialCsv}
                  disabled={exportableOfficialNotices.length === 0}
                  sx={{ minHeight: 38, whiteSpace: 'nowrap' }}
                >
                  Export 1-Year Alerts CSV ({exportableOfficialNotices.length})
                </Button>
              </>
            )}
          </Box>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            gap: 1.5,
            mb: 2.5,
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <ToggleButtonGroup
              value={utilityFilter}
              exclusive
              size="small"
              onChange={(_, val: 'All' | 'Water' | 'Electricity' | null) => {
                if (val) setUtilityFilter(val);
              }}
              aria-label="Filter official notices by utility"
            >
              <ToggleButton value="All" sx={{ minHeight: 38, px: 1.5 }}>
                All Official
              </ToggleButton>
              <ToggleButton value="Water" sx={{ minHeight: 38, px: 1.5 }}>
                Water
              </ToggleButton>
              <ToggleButton value="Electricity" sx={{ minHeight: 38, px: 1.5 }}>
                Electricity
              </ToggleButton>
            </ToggleButtonGroup>

            {suburbFilter !== 'all' && (
              <Button
                size="small"
                variant="outlined"
                color="primary"
                endIcon={<CloseRounded fontSize="small" />}
                onClick={() => onClearSuburb?.()}
                sx={{ minHeight: 38, whiteSpace: 'nowrap' }}
              >
                Suburb: {suburbFilter}
              </Button>
            )}
          </Box>

          <TextField
            size="small"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter official alerts by suburb or street..."
            sx={{ width: { xs: '100%', sm: 320 } }}
            slotProps={{
              htmlInput: { 'aria-label': 'Filter official outage alerts' },
              input: {
                sx: { minHeight: 38, borderRadius: 2.5, bgcolor: '#F9FAFB' },
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded sx={{ color: '#919EAB', fontSize: 20 }} aria-hidden="true" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear filter"
                      onClick={() => onSearchChange('')}
                    >
                      <CloseRounded fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
        </Box>

        {displayedAlerts.length === 0 ? (
          <Box
            sx={{
              py: 4.5,
              px: 2,
              borderRadius: 2,
              bgcolor: '#F4F6F8',
              textAlign: 'center',
            }}
          >
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {searchQuery
                ? `No official outage alerts matched "${searchQuery}" in this window.`
                : isAdmin && adminScope === 'archive'
                  ? 'No archived official City of Johannesburg outage alerts match the selected filters.'
                  : 'No official City of Johannesburg outage alerts recorded in the last 7 days for this filter.'}
            </Typography>
          </Box>
        ) : (
          <Box>
            {displayedAlerts.map((note, idx) => {
              const wardText = Array.from(
                new Set(note.wards.map((w) => formatWardLabel(w)))
              ).join(' / ');
              const suburbsText = note.suburbs.join(', ');
              const utilityType = getOutageUtilityType(note.body);
              const badgePalette = getUtilityBadgeStyle(utilityType);

              return (
                <Box key={note.key} component="article">
                  {idx > 0 && <Divider />}
                  <Box sx={{ py: 2 }}>
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                      }}
                    >
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>
                          {suburbsText}
                        </Box>
                        {wardText ? ` · ${wardText}` : ''}
                        {' · '}
                        <Box
                          component="time"
                          dateTime={note.created}
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatJHBDateTime(note.created)}
                        </Box>
                      </Typography>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            px: 1.15,
                            py: 0.3,
                            borderRadius: 1.5,
                            border: `1px solid ${badgePalette.border}`,
                            bgcolor: badgePalette.bg,
                            color: badgePalette.color,
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {utilityType}
                        </Box>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.6,
                            px: 1.15,
                            py: 0.3,
                            borderRadius: 1.5,
                            border: '1px solid #B6DCF2',
                            bgcolor: '#E6F2FA',
                            color: '#004B7A',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <AccountBalanceOutlined sx={{ fontSize: 14 }} aria-hidden="true" />
                          Official CoJ Alert
                        </Box>
                      </Box>
                    </Box>

                    <Typography
                      variant="body1"
                      sx={{
                        mt: 1,
                        fontSize: '0.9375rem',
                        lineHeight: 1.6,
                        color: 'text.primary',
                        whiteSpace: 'pre-line',
                        wordBreak: 'break-word',
                      }}
                    >
                      {note.body}
                    </Typography>

                    {(note.streets.length > 0 || note.infrastructure.length > 0) && (
                      <Typography
                        variant="caption"
                        sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
                      >
                        {[
                          note.streets.length > 0 ? `Streets: ${note.streets.join(', ')}` : '',
                          note.infrastructure.length > 0
                            ? `Infrastructure: ${note.infrastructure.join(', ')}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Typography>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}

        {!isAdmin && filteredAlerts.length > PUBLIC_MAX_ITEMS && (
          <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}>
            Showing the {PUBLIC_MAX_ITEMS} most recent official alerts from the last 7 days.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
