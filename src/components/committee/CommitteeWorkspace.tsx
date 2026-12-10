import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import AssessmentOutlined from '@mui/icons-material/AssessmentOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import CampaignRounded from '@mui/icons-material/CampaignRounded';
import CloudSyncOutlined from '@mui/icons-material/CloudSyncOutlined';
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import ListAltOutlined from '@mui/icons-material/ListAltOutlined';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import {
  COMMITTEE_DRIVE_FOLDER_URL,
  formatMemberDisplayName,
  getTodayDateKeyJHB,
} from '../../lib/committeeUtils';
import { supabase } from '../../lib/supabase';
import type {
  CommitteeMember,
  CommitteeTask,
  IssueEscalation,
  MeetingRecord,
  ReportedIssueRow,
} from '../../types/committee';
import type { NoteRow } from '../../types/water';
import type {
  BannerOutageItem,
  OutageOverrideRecord,
  SuburbManagedState,
} from '../../lib/outageBanner';
import { IssueEscalationDialog } from '../IssueEscalationDialog';
import { AllTasksPanel } from './AllTasksPanel';
import { CaseFollowUpsPanel } from './CaseFollowUpsPanel';
import { LiveOutageBannerManagerPanel } from './LiveOutageBannerManagerPanel';
import { MeetingsPanel } from './MeetingsPanel';
import { MembersPanel } from './MembersPanel';
import { MyTasksPanel } from './MyTasksPanel';
import { WeeklyReportsPanel } from './WeeklyReportsPanel';

export type CommitteeSubTab =
  | 'my-tasks'
  | 'all-tasks'
  | 'follow-ups'
  | 'meetings'
  | 'weekly-reports'
  | 'outage-banner'
  | 'members';

interface CommitteeWorkspaceProps {
  member: CommitteeMember;
  isAdmin: boolean;
  subTab: CommitteeSubTab;
  onSubTabChange: (tab: CommitteeSubTab) => void;
  onNavigateTab?: (tab: 'jw-issues' | 'sepush-pulls') => void;
  refreshTrigger?: number;
  onIssuesMutated?: () => void;
  notes: NoteRow[];
  activeBannerItems: BannerOutageItem[];
  managedSuburbs: SuburbManagedState[];
  ward124Enabled: boolean;
  onToggleWard124: (enabled: boolean) => void;
  latestApiFetchedAt: string | null;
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

function SummaryMetric({
  label,
  value,
  highlight = 'default',
}: {
  label: string;
  value: number;
  highlight?: 'default' | 'warning' | 'error' | 'primary';
}) {
  const palette =
    highlight === 'error' && value > 0
      ? { color: '#DC2626', bg: '#FEE2E2', border: '#0F0F14' }
      : highlight === 'warning' && value > 0
        ? { color: '#0F0F14', bg: '#FFD600', border: '#0F0F14' }
        : highlight === 'primary'
          ? { color: '#0F0F14', bg: '#DBEAFE', border: '#0F0F14' }
          : { color: '#0F0F14', bg: '#F5F4F8', border: '#0F0F14' };

  return (
    <Box
      sx={{
        p: 1.75,
        borderRadius: 2,
        bgcolor: palette.bg,
        border: `2px solid ${palette.border}`,
        boxShadow: '3px 3px 0px #0F0F14',
        height: '100%',
      }}
    >
      <Typography variant="caption" sx={{ color: '#0F0F14', fontWeight: 700, display: 'block' }}>
        {label}
      </Typography>
      <Typography
        variant="h4"
        sx={{
          mt: 0.5,
          fontWeight: 800,
          fontVariantNumeric: 'tabular-nums',
          color: palette.color,
          fontSize: { xs: '1.375rem', sm: '1.625rem' },
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

export function CommitteeWorkspace({
  member,
  isAdmin,
  subTab,
  onSubTabChange,
  onNavigateTab,
  refreshTrigger = 0,
  onIssuesMutated,
  notes,
  activeBannerItems,
  managedSuburbs,
  ward124Enabled,
  onToggleWard124,
  latestApiFetchedAt,
  needsTableSetup,
  supabaseSynced,
  onSaveOverride,
  onRemoveOverride,
}: CommitteeWorkspaceProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [issues, setIssues] = useState<ReportedIssueRow[]>([]);
  const [escalations, setEscalations] = useState<IssueEscalation[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [tasks, setTasks] = useState<CommitteeTask[]>([]);
  const [members, setMembers] = useState<CommitteeMember[]>([]);

  const [selectedIssueForEscalation, setSelectedIssueForEscalation] =
    useState<ReportedIssueRow | null>(null);

  useEffect(() => {
    if (!isAdmin && (subTab === 'members' || subTab === 'outage-banner')) {
      onSubTabChange('my-tasks');
    }
  }, [isAdmin, subTab, onSubTabChange]);

  const loadWorkspaceData = useCallback(
    async (isBackground = false) => {
      if (isBackground) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setFetchError(null);

      try {
        const membersPromise = isAdmin
          ? supabase.from('members').select('*').order('full_name', { ascending: true })
          : supabase
              .from('members')
              .select('user_id, full_name')
              .eq('active', true)
              .order('full_name', { ascending: true });

        const [issuesRes, escalationsRes, meetingsRes, tasksRes, membersRes] = await Promise.all([
          supabase.from('reported_issues').select('*').order('report_date', { ascending: false }),
          supabase
            .from('issue_escalations')
            .select('*')
            .order('escalated_at', { ascending: false }),
          supabase.from('meetings').select('*').order('meeting_date', { ascending: false }),
          supabase.from('tasks').select('*').order('created_at', { ascending: false }),
          membersPromise,
        ]);

        if (issuesRes.error) throw new Error(issuesRes.error.message);
        if (escalationsRes.error) throw new Error(escalationsRes.error.message);
        if (meetingsRes.error) throw new Error(meetingsRes.error.message);
        if (tasksRes.error) throw new Error(tasksRes.error.message);

        if (isAdmin) {
          if (membersRes.error) throw new Error(membersRes.error.message);
          setMembers((membersRes.data as CommitteeMember[] | null) ?? []);
        } else if (membersRes.error || !Array.isArray(membersRes.data)) {
          // Non-admins only need their own record if RLS restricts the members table.
          setMembers([member]);
        } else {
          // Strip member details (email, role, job_title, active, created_at) for non-admins.
          const displayRows: CommitteeMember[] = (
            membersRes.data as Array<{ user_id: string; full_name: string | null }>
          ).map((row) =>
            row.user_id === member.user_id
              ? member
              : {
                  user_id: row.user_id,
                  full_name: row.full_name,
                  email: '',
                  role: 'member',
                  job_title: null,
                  active: true,
                  created_at: '',
                }
          );
          if (!displayRows.some((m) => m.user_id === member.user_id)) {
            displayRows.unshift(member);
          }
          setMembers(displayRows);
        }

        setIssues((issuesRes.data as ReportedIssueRow[] | null) ?? []);
        setEscalations((escalationsRes.data as IssueEscalation[] | null) ?? []);
        setMeetings((meetingsRes.data as MeetingRecord[] | null) ?? []);
        setTasks((tasksRes.data as CommitteeTask[] | null) ?? []);
      } catch (err) {
        setFetchError(err instanceof Error ? err.message : 'Unable to load committee workspace.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, member]
  );

  useEffect(() => {
    loadWorkspaceData(false);
  }, [loadWorkspaceData, refreshTrigger]);

  const meetingsById = useMemo(() => {
    const map = new Map<string, MeetingRecord>();
    for (const m of meetings) map.set(m.id, m);
    return map;
  }, [meetings]);

  const issuesById = useMemo(() => {
    const map = new Map<string, ReportedIssueRow>();
    for (const iss of issues) {
      if (iss.id !== undefined && iss.id !== null) {
        map.set(String(iss.id), iss);
      }
    }
    return map;
  }, [issues]);

  const summaryCounts = useMemo(() => {
    const todayKey = getTodayDateKeyJHB();

    const escalationsByIssue = new Map<string, IssueEscalation[]>();
    for (const esc of escalations) {
      const list = escalationsByIssue.get(esc.issue_id) ?? [];
      list.push(esc);
      escalationsByIssue.set(esc.issue_id, list);
    }
    for (const list of escalationsByIssue.values()) {
      list.sort((a, b) => b.escalated_at.localeCompare(a.escalated_at));
    }

    const openIssuesList = issues.filter(
      (iss) => String(iss.status ?? '').trim().toLowerCase() !== 'resolved'
    );

    let neverEscalated = 0;
    let overdueFollowUps = 0;

    for (const iss of openIssuesList) {
      const idKey = iss.id !== undefined && iss.id !== null ? String(iss.id) : '';
      const escList = idKey ? escalationsByIssue.get(idKey) ?? [] : [];
      if (escList.length === 0) {
        neverEscalated += 1;
      } else {
        const nextDate = escList[0]?.next_follow_up_on;
        if (nextDate && nextDate <= todayKey) {
          overdueFollowUps += 1;
        }
      }
    }

    const myOpenTasksList = tasks.filter(
      (t) => t.assigned_to === member.user_id && t.status !== 'Done'
    );
    const tasksOverdue = tasks.filter(
      (t) => t.status !== 'Done' && Boolean(t.due_date && t.due_date < todayKey)
    ).length;

    return {
      openIssues: openIssuesList.length,
      neverEscalated,
      overdueFollowUps,
      myOpenTasks: myOpenTasksList.length,
      tasksOverdue,
    };
  }, [issues, escalations, tasks, member.user_id]);

  const activeSubTab: CommitteeSubTab =
    !isAdmin && (subTab === 'members' || subTab === 'outage-banner') ? 'my-tasks' : subTab;

  if (loading) {
    return (
      <Box
        aria-busy="true"
        aria-label="Loading committee workspace"
        sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2.5 }}
      >
        <Skeleton
          variant="rounded"
          sx={{ width: { xs: '100%', md: 280 }, height: { xs: 220, md: 480 }, borderRadius: 3 }}
        />
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Skeleton variant="rounded" height={124} sx={{ borderRadius: 3 }} />
          <Skeleton variant="rounded" height={320} sx={{ borderRadius: 3 }} />
        </Box>
      </Box>
    );
  }

  if (fetchError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => loadWorkspaceData(false)}>
            Retry
          </Button>
        }
      >
        {fetchError}
      </Alert>
    );
  }

  const workspaceMenuItems: Array<{
    value: CommitteeSubTab;
    label: string;
    subtitle: string;
    badge?: number;
    badgeColor?: 'primary' | 'warning' | 'error' | 'default';
    icon: typeof TaskAltOutlined;
  }> = [
    {
      value: 'my-tasks',
      label: 'My Tasks',
      subtitle: 'Assigned to you',
      badge: summaryCounts.myOpenTasks,
      badgeColor: summaryCounts.myOpenTasks > 0 ? 'primary' : 'default',
      icon: TaskAltOutlined,
    },
    {
      value: 'all-tasks',
      label: 'All Tasks',
      subtitle: isAdmin ? 'Create, assign & track' : 'Committee action list',
      badge: tasks.length,
      badgeColor: 'default',
      icon: ListAltOutlined,
    },
    {
      value: 'follow-ups',
      label: 'Case Follow-ups',
      subtitle: 'Open faults & escalations',
      badge: summaryCounts.openIssues,
      badgeColor: summaryCounts.overdueFollowUps > 0 ? 'warning' : 'default',
      icon: HistoryOutlined,
    },
    {
      value: 'meetings',
      label: 'Meetings & Minutes',
      subtitle: 'Agendas, notes & actions',
      badge: meetings.length,
      badgeColor: 'default',
      icon: EventNoteOutlined,
    },
    {
      value: 'weekly-reports',
      label: 'Weekly Reports',
      subtitle: 'Automated outage snapshots',
      icon: AssessmentOutlined,
    },
    ...(isAdmin
      ? [
          {
            value: 'outage-banner' as const,
            label: 'Live Outage Banner',
            subtitle: 'Real-time status overrides',
            badge: activeBannerItems.length,
            badgeColor: activeBannerItems.length > 0 ? ('error' as const) : ('default' as const),
            icon: CampaignRounded,
          },
          {
            value: 'members' as const,
            label: 'Members (Admin)',
            subtitle: 'Add & manage access',
            badge: members.length,
            badgeColor: 'default' as const,
            icon: GroupOutlined,
          },
        ]
      : []),
  ];

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        alignItems: 'flex-start',
        gap: 2.5,
      }}
    >
      <Card
        component="nav"
        aria-label="Committee member menu"
        sx={{
          width: { xs: '100%', md: 280 },
          flexShrink: 0,
          position: { md: 'sticky' },
          top: { md: 24 },
        }}
      >
        <Box
          sx={{
            p: 2,
            bgcolor: '#EDE9FE',
            borderBottom: '2px solid #0F0F14',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F0F14' }}>
              Committee Menu
            </Typography>
            <Chip
              size="small"
              label={isAdmin ? 'Admin' : 'Member'}
              color={isAdmin ? 'primary' : 'default'}
              variant={isAdmin ? 'filled' : 'outlined'}
              sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700 }}
            />
          </Box>
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontWeight: 600 }}
          >
            {formatMemberDisplayName(member)}
          </Typography>
        </Box>

        <Box sx={{ p: 1 }}>
          <Typography
            variant="overline"
            sx={{
              px: 1.5,
              pt: 0.75,
              pb: 0.5,
              display: 'block',
              color: 'text.secondary',
              fontWeight: 700,
              letterSpacing: 0.6,
            }}
          >
            Workspace
          </Typography>

          <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {workspaceMenuItems.map((item) => {
              const Icon = item.icon;
              const selected = activeSubTab === item.value;
              return (
                <ListItemButton
                  key={item.value}
                  selected={selected}
                  onClick={() => onSubTabChange(item.value)}
                  sx={{
                    minHeight: 48,
                    borderRadius: 2,
                    px: 1.5,
                    border: selected ? '2px solid #0F0F14' : '2px solid transparent',
                    '&.Mui-selected': {
                      bgcolor: '#EDE9FE',
                      color: '#0F0F14',
                      boxShadow: '2px 2px 0px #0F0F14',
                      '&:hover': { bgcolor: '#DDD6FE' },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 34,
                      color: selected ? 'primary.main' : 'text.secondary',
                    }}
                  >
                    <Icon fontSize="small" aria-hidden="true" />
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    secondary={item.subtitle}
                    slotProps={{
                      primary: {
                        variant: 'body2',
                        sx: { fontWeight: selected ? 700 : 600, lineHeight: 1.25 },
                      },
                      secondary: {
                        variant: 'caption',
                        sx: { color: 'text.secondary', lineHeight: 1.2 },
                      },
                    }}
                  />
                  {item.badge !== undefined && (
                    <Chip
                      size="small"
                      label={item.badge}
                      color={item.badgeColor ?? 'default'}
                      variant={selected ? 'filled' : 'outlined'}
                      sx={{ ml: 1, height: 22, fontSize: '0.72rem', fontWeight: 700 }}
                    />
                  )}
                </ListItemButton>
              );
            })}
          </List>

          <Divider sx={{ my: 1.5 }} />

          <Typography
            variant="overline"
            sx={{
              px: 1.5,
              pb: 0.5,
              display: 'block',
              color: 'text.secondary',
              fontWeight: 700,
              letterSpacing: 0.6,
            }}
          >
            Tools &amp; Shared Files
          </Typography>

          <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {onNavigateTab && (
              <>
                <ListItemButton
                  onClick={() => onNavigateTab('jw-issues')}
                  sx={{ minHeight: 48, borderRadius: 2, px: 1.5 }}
                >
                  <ListItemIcon sx={{ minWidth: 34, color: 'text.secondary' }}>
                    <AssignmentOutlined fontSize="small" aria-hidden="true" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Reported Issues & CSV"
                    secondary="Upload, paste, assign & export"
                    slotProps={{
                      primary: { variant: 'body2', sx: { fontWeight: 600, lineHeight: 1.25 } },
                      secondary: { variant: 'caption', sx: { lineHeight: 1.2 } },
                    }}
                  />
                </ListItemButton>

                <ListItemButton
                  onClick={() => onNavigateTab('sepush-pulls')}
                  sx={{ minHeight: 48, borderRadius: 2, px: 1.5 }}
                >
                  <ListItemIcon sx={{ minWidth: 34, color: 'text.secondary' }}>
                    <CloudSyncOutlined fontSize="small" aria-hidden="true" />
                  </ListItemIcon>
                  <ListItemText
                    primary="SePush API Pulls"
                    secondary="Pull logs & 1-year exports"
                    slotProps={{
                      primary: { variant: 'body2', sx: { fontWeight: 600, lineHeight: 1.25 } },
                      secondary: { variant: 'caption', sx: { lineHeight: 1.2 } },
                    }}
                  />
                </ListItemButton>
              </>
            )}

            <ListItemButton
              component="a"
              href={COMMITTEE_DRIVE_FOLDER_URL}
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                minHeight: 48,
                borderRadius: 2,
                px: 1.5,
                bgcolor: '#DBEAFE',
                border: '2px solid #0F0F14',
                boxShadow: '2px 2px 0px #0F0F14',
                '&:hover': { bgcolor: '#BFDBFE' },
              }}
            >
              <ListItemIcon sx={{ minWidth: 34, color: '#2563EB' }}>
                <FolderOutlined fontSize="small" aria-hidden="true" />
              </ListItemIcon>
              <ListItemText
                primary="Committee Google Drive"
                secondary="Open shared folder"
                slotProps={{
                  primary: {
                    variant: 'body2',
                    sx: { fontWeight: 800, color: '#0F0F14', lineHeight: 1.25 },
                  },
                  secondary: { variant: 'caption', sx: { lineHeight: 1.2 } },
                }}
              />
              <OpenInNewRounded sx={{ fontSize: 16, color: '#0F0F14', ml: 0.5 }} />
            </ListItemButton>
          </List>
        </Box>
      </Card>

      <Box sx={{ flex: 1, minWidth: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Card>
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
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
                <Typography variant="h6" sx={{ color: 'text.primary' }}>
                  Committee Workspace Summary
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  Internal case follow-ups, escalations, meeting minutes, and assigned actions
                </Typography>
              </Box>
              <Button
                variant="outlined"
                size="small"
                startIcon={<RefreshRounded />}
                onClick={() => loadWorkspaceData(true)}
                disabled={refreshing}
                sx={{ minHeight: 40 }}
              >
                {refreshing ? 'Refreshing...' : 'Refresh workspace'}
              </Button>
            </Box>

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 6, sm: 4, lg: 2.4 }}>
                <SummaryMetric
                  label="Open issues"
                  value={summaryCounts.openIssues}
                  highlight="primary"
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4, lg: 2.4 }}>
                <SummaryMetric
                  label="Never escalated"
                  value={summaryCounts.neverEscalated}
                  highlight="error"
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4, lg: 2.4 }}>
                <SummaryMetric
                  label="Overdue follow-ups"
                  value={summaryCounts.overdueFollowUps}
                  highlight="warning"
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 6, lg: 2.4 }}>
                <SummaryMetric
                  label="My open tasks"
                  value={summaryCounts.myOpenTasks}
                  highlight="primary"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, lg: 2.4 }}>
                <SummaryMetric
                  label="Tasks overdue"
                  value={summaryCounts.tasksOverdue}
                  highlight="error"
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {activeSubTab === 'my-tasks' && (
          <MyTasksPanel
            member={member}
            tasks={tasks}
            meetingsById={meetingsById}
            issuesById={issuesById}
            onTaskUpdated={() => loadWorkspaceData(true)}
            onOpenIssue={(issue) => setSelectedIssueForEscalation(issue)}
          />
        )}

        {activeSubTab === 'all-tasks' && (
          <AllTasksPanel
            tasks={tasks}
            members={members}
            meetings={meetings}
            issues={issues}
            isAdmin={isAdmin}
            onTasksChanged={() => loadWorkspaceData(true)}
            onOpenIssue={(issue) => setSelectedIssueForEscalation(issue)}
          />
        )}

        {activeSubTab === 'follow-ups' && (
          <CaseFollowUpsPanel
            member={member}
            issues={issues}
            escalations={escalations}
            members={members}
            onSelectIssue={(issue) => setSelectedIssueForEscalation(issue)}
          />
        )}

        {activeSubTab === 'meetings' && (
          <MeetingsPanel
            meetings={meetings}
            tasks={tasks}
            members={members}
            isAdmin={isAdmin}
            onMeetingsChanged={() => loadWorkspaceData(true)}
          />
        )}

        {activeSubTab === 'weekly-reports' && (
          <WeeklyReportsPanel
            notes={notes}
            issues={issues}
            ward124Enabled={ward124Enabled}
            isAdmin={isAdmin}
            adminEmail={member.email || ''}
          />
        )}

        {activeSubTab === 'outage-banner' && isAdmin && (
          <LiveOutageBannerManagerPanel
            activeBannerItems={activeBannerItems}
            managedSuburbs={managedSuburbs}
            ward124Enabled={ward124Enabled}
            onToggleWard124={onToggleWard124}
            latestApiFetchedAt={latestApiFetchedAt}
            adminDisplayName={formatMemberDisplayName(member)}
            needsTableSetup={needsTableSetup}
            supabaseSynced={supabaseSynced}
            onSaveOverride={onSaveOverride}
            onRemoveOverride={onRemoveOverride}
          />
        )}

        {activeSubTab === 'members' && isAdmin && (
          <MembersPanel
            currentMember={member}
            members={members}
            onMembersChanged={() => loadWorkspaceData(true)}
          />
        )}
      </Box>

      <IssueEscalationDialog
        open={Boolean(selectedIssueForEscalation)}
        issue={selectedIssueForEscalation}
        members={members}
        isAdmin={isAdmin}
        onClose={() => setSelectedIssueForEscalation(null)}
        onEscalationSaved={async (updatedIssue) => {
          if (updatedIssue) {
            setSelectedIssueForEscalation(updatedIssue);
          }
          await loadWorkspaceData(true);
          onIssuesMutated?.();
        }}
      />
    </Box>
  );
}
