import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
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
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import {
  formatJHBDateOnly,
  formatMemberDisplayName,
  getCalendarDaysSinceJHB,
  getTodayDateKeyJHB,
} from '../../lib/committeeUtils';
import type {
  CommitteeMember,
  IssueEscalation,
  ReportedIssueRow,
} from '../../types/committee';
import { formatJHBDateTime } from '../../utils/time';

interface CaseFollowUpsPanelProps {
  member: CommitteeMember;
  issues: ReportedIssueRow[];
  escalations: IssueEscalation[];
  members: CommitteeMember[];
  onSelectIssue: (issue: ReportedIssueRow) => void;
}

type FollowUpQuickFilter =
  | 'all'
  | 'never'
  | 'stale7'
  | 'due-today-overdue'
  | 'mine';

interface EnrichedCaseRow {
  issue: ReportedIssueRow;
  escalationCount: number;
  lastEscalationAt: string | null;
  daysSinceLastEscalation: number | null;
  daysOpen: number | null;
  nextFollowUpOn: string | null;
  isFollowUpDueOrOverdue: boolean;
  ownerName: string;
}

export function CaseFollowUpsPanel({
  member,
  issues,
  escalations,
  members,
  onSelectIssue,
}: CaseFollowUpsPanelProps) {
  const [quickFilter, setQuickFilter] = useState<FollowUpQuickFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const membersById = useMemo(() => {
    const map = new Map<string, CommitteeMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const enrichedCases = useMemo<EnrichedCaseRow[]>(() => {
    const now = new Date();
    const todayKey = getTodayDateKeyJHB(now);

    const escalationsByIssue = new Map<string, IssueEscalation[]>();
    for (const esc of escalations) {
      const list = escalationsByIssue.get(esc.issue_id) ?? [];
      list.push(esc);
      escalationsByIssue.set(esc.issue_id, list);
    }
    for (const list of escalationsByIssue.values()) {
      list.sort((a, b) => b.escalated_at.localeCompare(a.escalated_at));
    }

    const openIssues = issues.filter(
      (iss) => String(iss.status ?? '').trim().toLowerCase() !== 'resolved'
    );

    const mapped = openIssues.map((issue) => {
      const idKey = issue.id !== undefined && issue.id !== null ? String(issue.id) : '';
      const escList = idKey ? escalationsByIssue.get(idKey) ?? [] : [];
      const latestEsc = escList[0] ?? null;

      const lastEscalationAt = latestEsc ? latestEsc.escalated_at : null;
      const daysSinceLastEscalation = lastEscalationAt
        ? getCalendarDaysSinceJHB(lastEscalationAt, now)
        : null;
      const daysOpen = getCalendarDaysSinceJHB(issue.report_date, now);
      const nextFollowUpOn = latestEsc?.next_follow_up_on ?? null;
      const isFollowUpDueOrOverdue = Boolean(nextFollowUpOn && nextFollowUpOn <= todayKey);
      const owner = issue.assigned_to ? membersById.get(issue.assigned_to) : undefined;

      return {
        issue,
        escalationCount: escList.length,
        lastEscalationAt,
        daysSinceLastEscalation,
        daysOpen,
        nextFollowUpOn,
        isFollowUpDueOrOverdue,
        ownerName: owner
          ? formatMemberDisplayName(owner, false)
          : issue.assigned_to
            ? 'Assigned (Committee)'
            : 'Unassigned',
      };
    });

    // Sort so the most neglected cases appear first:
    // 1) Follow-up overdue/due today (earliest date first)
    // 2) Never escalated (oldest daysOpen first)
    // 3) Longest days since last escalation
    // 4) Longest days open
    return mapped.sort((a, b) => {
      if (a.isFollowUpDueOrOverdue !== b.isFollowUpDueOrOverdue) {
        return a.isFollowUpDueOrOverdue ? -1 : 1;
      }
      if (a.isFollowUpDueOrOverdue && b.isFollowUpDueOrOverdue && a.nextFollowUpOn && b.nextFollowUpOn) {
        const cmp = a.nextFollowUpOn.localeCompare(b.nextFollowUpOn);
        if (cmp !== 0) return cmp;
      }

      const aNever = a.escalationCount === 0;
      const bNever = b.escalationCount === 0;
      if (aNever !== bNever) return aNever ? -1 : 1;

      if (aNever && bNever) {
        return (b.daysOpen ?? -1) - (a.daysOpen ?? -1);
      }

      const staleDiff = (b.daysSinceLastEscalation ?? -1) - (a.daysSinceLastEscalation ?? -1);
      if (staleDiff !== 0) return staleDiff;

      return (b.daysOpen ?? -1) - (a.daysOpen ?? -1);
    });
  }, [issues, escalations, membersById]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCases.filter((item) => {
      if (quickFilter === 'never' && item.escalationCount !== 0) return false;
      if (quickFilter === 'stale7') {
        const isStaleEscalation =
          item.daysSinceLastEscalation !== null && item.daysSinceLastEscalation >= 7;
        const isStaleUnescalated = item.escalationCount === 0 && (item.daysOpen ?? 0) >= 7;
        if (!isStaleEscalation && !isStaleUnescalated) return false;
      }
      if (quickFilter === 'due-today-overdue' && !item.isFollowUpDueOrOverdue) return false;
      if (quickFilter === 'mine' && item.issue.assigned_to !== member.user_id) return false;

      if (q) {
        const haystack = [
          item.issue.ref_no,
          item.issue.address,
          item.issue.full_name,
          item.issue.details,
          item.issue.status,
          item.ownerName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [enrichedCases, quickFilter, searchQuery, member.user_id]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              alignItems: { xs: 'stretch', md: 'center' },
              justifyContent: 'space-between',
              gap: 1.5,
              mb: 2,
            }}
          >
            <Box>
              <Typography variant="h6">Case Follow-ups (Open Issues)</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Sorted with overdue follow-ups, unescalated faults, and longest waiting cases
                first. Click any row to open the escalation log.
              </Typography>
            </Box>

            <TextField
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref no., address, resident, owner..."
              sx={{ width: { xs: '100%', md: 300 } }}
              slotProps={{
                htmlInput: { 'aria-label': 'Search open cases' },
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
                        aria-label="Clear case search"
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

          <ToggleButtonGroup
            value={quickFilter}
            exclusive
            size="small"
            onChange={(_, val: FollowUpQuickFilter | null) => {
              if (val) setQuickFilter(val);
            }}
            aria-label="Follow-up quick filters"
            sx={{
              flexWrap: 'wrap',
              gap: 0.75,
              '& .MuiToggleButtonGroup-grouped': {
                border: '1px solid rgba(145, 158, 171, 0.28) !important',
                borderRadius: '10px !important',
                ml: '0 !important',
              },
            }}
          >
            <ToggleButton value="all" sx={{ minHeight: 40, px: 1.5 }}>
              All Open ({enrichedCases.length})
            </ToggleButton>
            <ToggleButton value="never" sx={{ minHeight: 40, px: 1.5 }}>
              Never escalated
            </ToggleButton>
            <ToggleButton value="stale7" sx={{ minHeight: 40, px: 1.5 }}>
              No follow-up in 7+ days
            </ToggleButton>
            <ToggleButton value="due-today-overdue" sx={{ minHeight: 40, px: 1.5 }}>
              Follow-up due today/overdue
            </ToggleButton>
            <ToggleButton value="mine" sx={{ minHeight: 40, px: 1.5 }}>
              Mine
            </ToggleButton>
          </ToggleButtonGroup>
        </CardContent>
      </Card>

      {filteredCases.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 5, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {enrichedCases.length === 0
                ? 'All reported issues are currently resolved.'
                : 'No open cases match the selected filter.'}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="small" aria-label="Case follow-ups table" sx={{ minWidth: 960 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: '#F4F6F8' }}>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Ref No.</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Address &amp; Issue</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Days Open</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Escalations</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Last Escalation
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Next Follow-up
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Owner</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCases.map((item) => {
                  const rowKey = String(item.issue.id ?? item.issue.ref_no ?? item.issue.address);
                  return (
                    <TableRow
                      key={rowKey}
                      hover
                      onClick={() => onSelectIssue(item.issue)}
                      sx={{
                        cursor: 'pointer',
                        '& td': { verticalAlign: 'top', py: 1.5 },
                      }}
                    >
                      <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                        {item.issue.ref_no || '—'}
                      </TableCell>
                      <TableCell sx={{ minWidth: 240 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {item.issue.address || '—'}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.secondary',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {item.issue.details || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip size="small" label={item.issue.status || 'Reported'} variant="outlined" />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {item.daysOpen !== null ? `${item.daysOpen}d` : '—'}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip
                          size="small"
                          label={item.escalationCount}
                          color={item.escalationCount === 0 ? 'error' : 'primary'}
                          variant={item.escalationCount === 0 ? 'filled' : 'outlined'}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {item.lastEscalationAt ? (
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {item.daysSinceLastEscalation === 0
                                ? 'Today'
                                : `${item.daysSinceLastEscalation}d ago`}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {formatJHBDateTime(item.lastEscalationAt)}
                            </Typography>
                          </Box>
                        ) : (
                          <Typography variant="caption" sx={{ color: 'error.main', fontWeight: 600 }}>
                            Never escalated
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {item.nextFollowUpOn ? (
                          <Chip
                            size="small"
                            label={formatJHBDateOnly(item.nextFollowUpOn)}
                            color={item.isFollowUpDueOrOverdue ? 'warning' : 'default'}
                            variant={item.isFollowUpDueOrOverdue ? 'filled' : 'outlined'}
                          />
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{item.ownerName}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </Box>
  );
}
