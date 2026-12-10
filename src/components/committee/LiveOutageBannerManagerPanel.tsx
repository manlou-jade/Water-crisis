import { useMemo, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Collapse from '@mui/material/Collapse';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import InputAdornment from '@mui/material/InputAdornment';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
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
import BoltRounded from '@mui/icons-material/BoltRounded';
import CampaignRounded from '@mui/icons-material/CampaignRounded';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import {
  formatBannerTimeSAST,
  OUTAGE_OVERRIDES_SETUP_SQL,
  type BannerOutageItem,
  type ManualOutageStatus,
  type OutageOverrideRecord,
  type SuburbManagedState,
} from '../../lib/outageBanner';
import { BRUTAL_YELLOW, INK_BLACK, MANLOU_LAVENDER, MANLOU_SKY, MANLOU_VIOLET } from '../../theme';
import { formatJHBDateTime } from '../../utils/time';
import { ActiveOutageBanner } from '../ActiveOutageBanner';

interface LiveOutageBannerManagerPanelProps {
  activeBannerItems: BannerOutageItem[];
  managedSuburbs: SuburbManagedState[];
  ward124Enabled: boolean;
  onToggleWard124: (enabled: boolean) => void;
  latestApiFetchedAt: string | null;
  adminDisplayName: string;
  needsTableSetup: boolean;
  supabaseSynced: boolean;
  onSaveOverride: (record: OutageOverrideRecord) => Promise<{
    syncedToSupabase: boolean;
    needsTableSetup: boolean;
    error: string | null;
  }>;
  onRemoveOverride: (suburb: string) => Promise<{
    syncedToSupabase: boolean;
    needsTableSetup: boolean;
    error: string | null;
  }>;
}

const STATUS_OPTIONS: Array<{ value: ManualOutageStatus; label: string }> = [
  { value: 'active_water', label: 'Active Water Outage' },
  { value: 'active_electricity', label: 'Active Electricity Outage' },
  { value: 'both_out', label: 'Both Out' },
  { value: 'cleared', label: 'Restored / Clear' },
];

const QUICK_MESSAGE_TEMPLATES = [
  'Low pressure / no supply reported',
  'Burst main — Johannesburg Water repair logged',
  'City Power outage / area trip reported',
  'Water & power both interrupted',
  'Supply restored — pressure recovering',
];

interface RowDraft {
  status: ManualOutageStatus;
  message: string;
}

function getEffectiveBadgeStyle(status: ManualOutageStatus) {
  if (status === 'active_water') {
    return { label: 'Water Outage', bg: '#2563EB', color: '#FFFFFF' };
  }
  if (status === 'active_electricity') {
    return { label: 'Electricity Outage', bg: '#FACC15', color: INK_BLACK };
  }
  if (status === 'both_out') {
    return { label: 'Both Out', bg: '#DC2626', color: '#FFFFFF' };
  }
  return { label: 'Clear', bg: '#BBF7D0', color: INK_BLACK };
}

export function LiveOutageBannerManagerPanel({
  activeBannerItems,
  managedSuburbs,
  ward124Enabled,
  onToggleWard124,
  latestApiFetchedAt,
  adminDisplayName,
  needsTableSetup,
  supabaseSynced,
  onSaveOverride,
  onRemoveOverride,
}: LiveOutageBannerManagerPanelProps) {
  const [selectedSuburb, setSelectedSuburb] = useState<string>(
    () => managedSuburbs[0]?.suburb ?? 'Robertsham'
  );
  const [quickStatus, setQuickStatus] = useState<ManualOutageStatus>('active_water');
  const [quickMessage, setQuickMessage] = useState<string>('Low pressure / no supply reported');
  const [submittingQuick, setSubmittingQuick] = useState(false);
  const [quickFeedback, setQuickFeedback] = useState<{
    severity: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const [wardTableFilter, setWardTableFilter] = useState<'all' | '54' | '55' | '124'>('all');
  const [onlyAffectedFilter, setOnlyAffectedFilter] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [busySuburb, setBusySuburb] = useState<string | null>(null);
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { severity: 'success' | 'error'; text: string }>
  >({});

  const [showSqlHelp, setShowSqlHelp] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const suburbOptionsSorted = useMemo(
    () => [...managedSuburbs].sort((a, b) => a.suburb.localeCompare(b.suburb)),
    [managedSuburbs]
  );

  const filteredSuburbs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return managedSuburbs.filter((item) => {
      if (wardTableFilter !== 'all') {
        const parts = item.ward.split('/').map((p) => p.trim());
        if (!parts.includes(wardTableFilter)) return false;
      }
      if (onlyAffectedFilter) {
        if (item.effectiveStatus === 'cleared' && !item.apiActive && !item.overrideActive) {
          return false;
        }
      }
      if (q) {
        const hay = `${item.suburb} ${item.wardCode} ${item.effectiveMessage} ${item.apiMessage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [managedSuburbs, wardTableFilter, onlyAffectedFilter, searchQuery]);

  const handleQuickPublish = async (e: FormEvent) => {
    e.preventDefault();
    const target = managedSuburbs.find((s) => s.suburb === selectedSuburb);
    if (!target) return;

    const cleanMessage =
      quickMessage.trim() ||
      (quickStatus === 'cleared'
        ? 'Restored / Resolved by Admin'
        : quickStatus === 'active_electricity'
          ? 'Electricity outage reported'
          : quickStatus === 'both_out'
            ? 'Water & electricity outages reported'
            : 'Low pressure / no supply reported');

    setSubmittingQuick(true);
    setQuickFeedback(null);

    try {
      const res = await onSaveOverride({
        suburb: target.suburb,
        ward: target.ward,
        status: quickStatus,
        message: cleanMessage,
        updated_at: new Date().toISOString(),
        updated_by: adminDisplayName,
      });

      setDrafts((prev) => {
        const next = { ...prev };
        delete next[target.suburb];
        return next;
      });

      if (res.error) {
        setQuickFeedback({ severity: 'error', text: res.error });
      } else {
        setQuickFeedback({
          severity: 'success',
          text:
            quickStatus === 'cleared'
              ? `${target.suburb} marked Restored / Resolved by Admin and removed from the News Flash banner.`
              : `Live News Flash banner updated for ${target.suburb} (${target.wardCode}).`,
        });
      }
    } finally {
      setSubmittingQuick(false);
    }
  };

  const getRowDraft = (row: SuburbManagedState): RowDraft =>
    drafts[row.suburb] ?? {
      status: row.effectiveStatus,
      message:
        row.effectiveStatus !== 'cleared'
          ? row.effectiveMessage
          : row.override?.message || '',
    };

  const updateRowDraft = (
    row: SuburbManagedState,
    field: keyof RowDraft,
    value: string
  ) => {
    setDrafts((prev) => {
      const base = prev[row.suburb] ?? {
        status: row.effectiveStatus,
        message:
          row.effectiveStatus !== 'cleared'
            ? row.effectiveMessage
            : row.override?.message || '',
      };
      const next: RowDraft = {
        ...base,
        [field]: value,
      } as RowDraft;

      if (field === 'status' && value === 'cleared' && !next.message.trim()) {
        next.message = 'Restored / Resolved by Admin';
      } else if (field === 'status' && value !== 'cleared' && !next.message.trim()) {
        next.message =
          value === 'active_electricity'
            ? 'Electricity outage reported'
            : value === 'both_out'
              ? 'Water & electricity outages reported'
              : 'Low pressure / no supply reported';
      }

      return { ...prev, [row.suburb]: next };
    });

    setRowFeedback((prev) => {
      if (!prev[row.suburb]) return prev;
      const copy = { ...prev };
      delete copy[row.suburb];
      return copy;
    });
  };

  const handleSaveRow = async (row: SuburbManagedState) => {
    const draft = getRowDraft(row);
    const cleanMsg =
      draft.message.trim() ||
      (draft.status === 'cleared'
        ? 'Restored / Resolved by Admin'
        : draft.status === 'active_electricity'
          ? 'Electricity outage reported'
          : draft.status === 'both_out'
            ? 'Water & electricity outages reported'
            : 'Low pressure / no supply reported');

    setBusySuburb(row.suburb);
    try {
      const res = await onSaveOverride({
        suburb: row.suburb,
        ward: row.ward,
        status: draft.status,
        message: cleanMsg,
        updated_at: new Date().toISOString(),
        updated_by: adminDisplayName,
      });

      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[row.suburb];
        return copy;
      });
      setRowFeedback((prev) => ({
        ...prev,
        [row.suburb]: res.error
          ? { severity: 'error', text: res.error }
          : {
              severity: 'success',
              text: draft.status === 'cleared' ? 'Marked Restored' : 'Published',
            },
      }));
    } finally {
      setBusySuburb(null);
    }
  };

  const handleMarkRestoredByAdmin = async (row: SuburbManagedState) => {
    setBusySuburb(row.suburb);
    try {
      const res = await onSaveOverride({
        suburb: row.suburb,
        ward: row.ward,
        status: 'cleared',
        message: 'Restored / Resolved by Admin',
        updated_at: new Date().toISOString(),
        updated_by: adminDisplayName,
      });

      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[row.suburb];
        return copy;
      });
      setRowFeedback((prev) => ({
        ...prev,
        [row.suburb]: res.error
          ? { severity: 'error', text: res.error }
          : { severity: 'success', text: 'Restored by Admin' },
      }));
    } finally {
      setBusySuburb(null);
    }
  };

  const handleRevertToApi = async (row: SuburbManagedState) => {
    setBusySuburb(row.suburb);
    try {
      const res = await onRemoveOverride(row.suburb);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[row.suburb];
        return copy;
      });
      setRowFeedback((prev) => ({
        ...prev,
        [row.suburb]: res.error
          ? { severity: 'error', text: res.error }
          : { severity: 'success', text: 'Reverted to API' },
      }));
    } finally {
      setBusySuburb(null);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(OUTAGE_OVERRIDES_SETUP_SQL);
      setSqlCopied(true);
      window.setTimeout(() => setSqlCopied(false), 2500);
    } catch {
      setSqlCopied(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Card>
        <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 2,
              mb: 2,
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CampaignRounded sx={{ color: MANLOU_VIOLET, fontSize: 24 }} aria-hidden="true" />
                <Typography variant="h6" sx={{ color: INK_BLACK }}>
                  Live Outage Banner Manager
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.4, maxWidth: 740 }}>
                Post real-time Water or Electricity outages or mark automated SePush alerts as
                restored between the 12-hour EskomSePush API pulls. Admin overrides take immediate
                priority over older API data until the next fresh API update arrives.
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  mt: 0.75,
                  color: 'text.secondary',
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Latest automated SePush sync:{' '}
                {latestApiFetchedAt ? `${formatJHBDateTime(latestApiFetchedAt)} SAST` : 'Pending'}{' '}
                · Storage: {supabaseSynced ? 'Synced via Supabase + Browser' : 'Active in Browser'}
              </Typography>
            </Box>

            <Box
              sx={{
                px: 1.5,
                py: 0.75,
                borderRadius: 2,
                bgcolor: MANLOU_SKY,
                border: `2px solid ${INK_BLACK}`,
                boxShadow: `2px 2px 0px ${INK_BLACK}`,
              }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={ward124Enabled}
                    onChange={(e) => onToggleWard124(e.target.checked)}
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': { color: MANLOU_VIOLET },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: MANLOU_VIOLET,
                      },
                    }}
                  />
                }
                label="Include Ward 124 suburbs"
                sx={{
                  m: 0,
                  '& .MuiFormControlLabel-label': {
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: INK_BLACK,
                    whiteSpace: 'nowrap',
                  },
                }}
              />
            </Box>
          </Box>

          {needsTableSetup && (
            <Alert
              severity="info"
              sx={{ mb: 2 }}
              action={
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => setShowSqlHelp((v) => !v)}
                  sx={{ minHeight: 32, whiteSpace: 'nowrap' }}
                >
                  {showSqlHelp ? 'Hide SQL' : 'Supabase Sync SQL'}
                </Button>
              }
            >
              Changes apply immediately on this browser. To sync manual banner overrides across all
              public visitors via Supabase, create the <code>outage_banner_overrides</code> table
              once using the setup SQL.
            </Alert>
          )}

          <Collapse in={showSqlHelp && needsTableSetup}>
            <Box
              sx={{
                mb: 2.5,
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
                  Run in Supabase Dashboard → SQL Editor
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
                {OUTAGE_OVERRIDES_SETUP_SQL}
              </Box>
            </Box>
          </Collapse>

          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 800, color: INK_BLACK, mb: 1 }}
          >
            Live Public News Flash Preview
          </Typography>
          <ActiveOutageBanner
            outages={activeBannerItems}
            ward124Enabled={ward124Enabled}
            previewMode
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
          <Typography variant="h6" sx={{ color: INK_BLACK, mb: 0.5 }}>
            Add / Post Manual Outage Alert
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            Immediately add or update a suburb status in the News Flash banner without waiting for
            the next 12-hour API pull.
          </Typography>

          <Box component="form" onSubmit={handleQuickPublish}>
            <Grid container spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <Grid size={{ xs: 12, sm: 4, md: 3 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="banner-quick-suburb-label">Suburb</InputLabel>
                  <Select
                    labelId="banner-quick-suburb-label"
                    label="Suburb"
                    value={selectedSuburb}
                    onChange={(e) => {
                      const nextSuburb = e.target.value;
                      setSelectedSuburb(nextSuburb);
                      const found = managedSuburbs.find((s) => s.suburb === nextSuburb);
                      if (found) {
                        setQuickStatus(
                          found.effectiveStatus !== 'cleared'
                            ? found.effectiveStatus
                            : 'active_water'
                        );
                        setQuickMessage(
                          found.effectiveStatus !== 'cleared'
                            ? found.effectiveMessage
                            : 'Low pressure / no supply reported'
                        );
                      }
                    }}
                    disabled={submittingQuick}
                  >
                    {suburbOptionsSorted.map((s) => (
                      <MenuItem key={s.suburb} value={s.suburb}>
                        {s.suburb} ({s.wardCode})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={{ xs: 12, sm: 4, md: 3 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="banner-quick-status-label">Status</InputLabel>
                  <Select
                    labelId="banner-quick-status-label"
                    label="Status"
                    value={quickStatus}
                    onChange={(e) => {
                      const next = e.target.value as ManualOutageStatus;
                      setQuickStatus(next);
                      if (next === 'cleared') {
                        setQuickMessage('Restored / Resolved by Admin');
                      } else if (next === 'active_electricity') {
                        setQuickMessage('City Power outage / power interruption reported');
                      } else if (next === 'both_out') {
                        setQuickMessage('Water and electricity outages reported');
                      } else if (!quickMessage.trim() || quickMessage.includes('Restored')) {
                        setQuickMessage('Low pressure / no supply reported');
                      }
                    }}
                    disabled={submittingQuick}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={{ xs: 12, sm: 4, md: 6 }}>
                <TextField
                  label="1-Line Status Note"
                  size="small"
                  fullWidth
                  value={quickMessage}
                  onChange={(e) => setQuickMessage(e.target.value)}
                  placeholder="e.g., Low pressure / no supply reported"
                  disabled={submittingQuick}
                  slotProps={{ htmlInput: { maxLength: 140 } }}
                />
              </Grid>
            </Grid>

            <Box
              sx={{
                mt: 1.5,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, mr: 0.5 }}>
                  Quick notes:
                </Typography>
                {QUICK_MESSAGE_TEMPLATES.map((tpl) => (
                  <Button
                    key={tpl}
                    type="button"
                    size="small"
                    variant="outlined"
                    onClick={() => setQuickMessage(tpl)}
                    sx={{
                      minHeight: 28,
                      px: 1.1,
                      py: 0.2,
                      fontSize: '0.73rem',
                      boxShadow: `1px 1px 0px ${INK_BLACK}`,
                    }}
                  >
                    {tpl}
                  </Button>
                ))}
              </Box>

              <Button
                type="submit"
                variant="contained"
                disabled={submittingQuick}
                startIcon={<SaveRounded />}
                sx={{
                  minHeight: 40,
                  px: 2.25,
                  bgcolor: BRUTAL_YELLOW,
                  color: INK_BLACK,
                  whiteSpace: 'nowrap',
                  '&:hover': { bgcolor: '#FFE433' },
                }}
              >
                {submittingQuick ? 'Publishing...' : 'Publish to News Flash Banner'}
              </Button>
            </Box>
          </Box>

          {quickFeedback && (
            <Alert severity={quickFeedback.severity} sx={{ mt: 2 }}>
              {quickFeedback.text}
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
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
              <Typography variant="h6" sx={{ color: INK_BLACK }}>
                All Suburbs Status Override Table ({filteredSuburbs.length})
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Toggle any suburb directly, edit its 1-line note, or mark an API-pulled outage as
                Restored / Resolved by Admin.
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
              <ToggleButtonGroup
                value={wardTableFilter}
                exclusive
                size="small"
                onChange={(_, val: 'all' | '54' | '55' | '124' | null) => {
                  if (val !== null) setWardTableFilter(val);
                }}
                aria-label="Filter suburbs by ward"
              >
                <ToggleButton value="all" sx={{ minHeight: 36, px: 1.25 }}>
                  All
                </ToggleButton>
                <ToggleButton value="54" sx={{ minHeight: 36, px: 1.25 }}>
                  Ward 54
                </ToggleButton>
                <ToggleButton value="55" sx={{ minHeight: 36, px: 1.25 }}>
                  Ward 55
                </ToggleButton>
                {ward124Enabled && (
                  <ToggleButton value="124" sx={{ minHeight: 36, px: 1.25 }}>
                    Ward 124
                  </ToggleButton>
                )}
              </ToggleButtonGroup>

              <FormControlLabel
                control={
                  <Switch
                    checked={onlyAffectedFilter}
                    onChange={(e) => setOnlyAffectedFilter(e.target.checked)}
                    size="small"
                  />
                }
                label="Affected / Overridden only"
                sx={{
                  m: 0,
                  '& .MuiFormControlLabel-label': { fontSize: '0.8rem', fontWeight: 700 },
                }}
              />

              <TextField
                size="small"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search suburb..."
                sx={{ width: { xs: '100%', sm: 210 } }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Search suburbs in banner manager' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded sx={{ fontSize: 18, color: INK_BLACK }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
          </Box>

          <TableContainer
            sx={{
              overflowX: 'auto',
              borderRadius: 2,
              border: `2px solid ${INK_BLACK}`,
            }}
          >
            <Table size="small" aria-label="Live Outage Banner Suburbs" sx={{ minWidth: 960 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: MANLOU_LAVENDER }}>
                  <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>Suburb</TableCell>
                  <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>12h SePush API</TableCell>
                  <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>Live Banner</TableCell>
                  <TableCell sx={{ fontWeight: 800, minWidth: 210 }}>Override Status</TableCell>
                  <TableCell sx={{ fontWeight: 800, minWidth: 250 }}>1-Line Banner Message</TableCell>
                  <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredSuburbs.map((row) => {
                  const draft = getRowDraft(row);
                  const isBusy = busySuburb === row.suburb;
                  const feedback = rowFeedback[row.suburb];
                  const badge = getEffectiveBadgeStyle(row.effectiveStatus);
                  const hasDraftChanges =
                    draft.status !== row.effectiveStatus ||
                    draft.message.trim() !==
                      (row.effectiveStatus !== 'cleared'
                        ? row.effectiveMessage
                        : row.override?.message || ''
                      ).trim();

                  return (
                    <TableRow
                      key={row.suburb}
                      hover
                      sx={{
                        bgcolor:
                          row.effectiveStatus !== 'cleared' ? '#FFFBEB' : 'transparent',
                        '& td': { verticalAlign: 'middle', py: 1.25 },
                      }}
                    >
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 800, color: INK_BLACK }}>
                          {row.suburb}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                          {row.wardCode}
                        </Typography>
                      </TableCell>

                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                            fontWeight: 700,
                            color: row.apiActive ? '#DC2626' : 'text.secondary',
                          }}
                        >
                          {row.apiHealth}
                          {row.apiCurrentReports !== null ? ` (${row.apiCurrentReports})` : ''}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                            color: 'text.secondary',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {row.apiFetchedAt
                            ? formatBannerTimeSAST(row.apiFetchedAt)
                            : 'No pull yet'}
                        </Typography>
                      </TableCell>

                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            px: 1,
                            py: 0.3,
                            borderRadius: 1.25,
                            bgcolor: badge.bg,
                            color: badge.color,
                            border: `1.5px solid ${INK_BLACK}`,
                            fontSize: '0.73rem',
                            fontWeight: 800,
                          }}
                        >
                          {row.effectiveStatus === 'active_water' && (
                            <WaterDropRounded sx={{ fontSize: 13 }} />
                          )}
                          {row.effectiveStatus === 'active_electricity' && (
                            <BoltRounded sx={{ fontSize: 13 }} />
                          )}
                          {row.effectiveStatus === 'both_out' && (
                            <WarningAmberRounded sx={{ fontSize: 13 }} />
                          )}
                          {row.effectiveStatus === 'cleared' && (
                            <CheckCircleOutlineRounded sx={{ fontSize: 13 }} />
                          )}
                          {badge.label}
                        </Box>
                        <Typography
                          variant="caption"
                          sx={{ display: 'block', mt: 0.35, color: 'text.secondary', fontWeight: 600 }}
                        >
                          {row.overrideActive
                            ? `Admin override (${formatBannerTimeSAST(row.override?.updated_at)})`
                            : row.apiActive
                              ? 'From SePush API'
                              : row.override
                                ? 'Superseded by newer API'
                                : 'Healthy'}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Select
                          size="small"
                          fullWidth
                          value={draft.status}
                          disabled={isBusy}
                          onChange={(e) => updateRowDraft(row, 'status', e.target.value)}
                          inputProps={{ 'aria-label': `Status override for ${row.suburb}` }}
                          sx={{ bgcolor: '#FFFFFF', fontSize: '0.82rem', fontWeight: 600 }}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <MenuItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </TableCell>

                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          value={draft.message}
                          disabled={isBusy}
                          placeholder="Short 1-line status note..."
                          onChange={(e) => updateRowDraft(row, 'message', e.target.value)}
                          slotProps={{
                            htmlInput: {
                              maxLength: 140,
                              'aria-label': `Status note for ${row.suburb}`,
                            },
                          }}
                          sx={{ bgcolor: '#FFFFFF' }}
                        />
                      </TableCell>

                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                          <Button
                            size="small"
                            variant="contained"
                            color="primary"
                            disabled={isBusy || (!hasDraftChanges && !row.apiActive)}
                            startIcon={<SaveRounded sx={{ fontSize: 15 }} />}
                            onClick={() => handleSaveRow(row)}
                            sx={{ minHeight: 34, px: 1.25 }}
                          >
                            Save
                          </Button>

                          {row.effectiveStatus !== 'cleared' && (
                            <Button
                              size="small"
                              variant="outlined"
                              disabled={isBusy}
                              startIcon={<CheckCircleOutlineRounded sx={{ fontSize: 15 }} />}
                              onClick={() => handleMarkRestoredByAdmin(row)}
                              sx={{
                                minHeight: 34,
                                px: 1.25,
                                bgcolor: '#BBF7D0',
                                '&:hover': { bgcolor: '#86EFAC' },
                              }}
                            >
                              Mark Restored
                            </Button>
                          )}

                          {row.override && (
                            <Button
                              size="small"
                              variant="outlined"
                              disabled={isBusy}
                              startIcon={<RestoreRounded sx={{ fontSize: 15 }} />}
                              onClick={() => handleRevertToApi(row)}
                              sx={{ minHeight: 34, px: 1.15 }}
                            >
                              Revert to API
                            </Button>
                          )}
                        </Box>

                        {feedback && (
                          <Typography
                            variant="caption"
                            sx={{
                              display: 'block',
                              mt: 0.4,
                              fontWeight: 700,
                              color:
                                feedback.severity === 'error' ? '#DC2626' : '#15803D',
                            }}
                          >
                            {feedback.text}
                          </Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
}
