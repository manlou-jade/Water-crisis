import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import AssignmentTurnedInOutlined from '@mui/icons-material/AssignmentTurnedInOutlined';
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import ListAltOutlined from '@mui/icons-material/ListAltOutlined';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import { getTodayDateKeyJHB } from '../../lib/committeeUtils';
import { supabase } from '../../lib/supabase';
import type {
  CommitteeMember,
  CommitteeTask,
  IssueEscalation,
  MeetingRecord,
  ReportedIssueRow,
} from '../../types/committee';
import { IssueEscalationDialog } from '../IssueEscalationDialog';
import { AllTasksPanel } from './AllTasksPanel';
import { CaseFollowUpsPanel } from './CaseFollowUpsPanel';
import { MeetingsPanel } from './MeetingsPanel';
import { MembersPanel } from './MembersPanel';
import { MyTasksPanel } from './MyTasksPanel';

export type CommitteeSubTab = 'my-tasks' | 'all-tasks' | 'follow-ups' | 'meetings' | 'members';

interface CommitteeWorkspaceProps {
  member: CommitteeMember;
  isAdmin: boolean;
  subTab: CommitteeSubTab;
  onSubTabChange: (tab: CommitteeSubTab) => void;
  refreshTrigger?: number;
  onIssuesMutated?: () => void;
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
      ? { color: '#B71D18', bg: '#FFF5F2', border: '#F9B889' }
      : highlight === 'warning' && value > 0
        ? { color: '#B76E00', bg: '#FFFDF2', border: '#F2D379' }
        : highlight === 'primary'
          ? { color: '#004B7A', bg: '#F0F7FC', border: '#B6DCF2' }
          : { color: '#1C252E', bg: '#F9FAFB', border: 'rgba(145, 158, 171, 0.24)' };

  return (
    <Box
      sx={{
        p: 1.75,
        borderRadius: 2.5,
        bgcolor: palette.bg,
        border: `1px solid ${palette.border}`,
        height: '100%',
      }}
    >
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}>
        {label}
      </Typography>
      <Typography
        variant="h4"
        sx={{
          mt: 0.5,
          fontWeight: 700,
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
  refreshTrigger = 0,
  onIssuesMutated,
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
    if (!isAdmin && subTab === 'members') {
      onSubTabChange('my-tasks');
    }
  }, [isAdmin, subTab, onSubTabChange]);

  const loadWorkspaceData = useCallback(async (isBackground = false) => {
    if (isBackground) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setFetchError(null);

    try {
      const [issuesRes, escalationsRes, meetingsRes, tasksRes, membersRes] = await Promise.all([
        supabase.from('reported_issues').select('*').order('report_date', { ascending: false }),
        supabase
          .from('issue_escalations')
          .select('*')
          .order('escalated_at', { ascending: false }),
        supabase.from('meetings').select('*').order('meeting_date', { ascending: false }),
        supabase.from('tasks').select('*').order('created_at', { ascending: false }),
        supabase.from('members').select('*').order('full_name', { ascending: true }),
      ]);

      if (issuesRes.error) throw new Error(issuesRes.error.message);
      if (escalationsRes.error) throw new Error(escalationsRes.error.message);
      if (meetingsRes.error) throw new Error(meetingsRes.error.message);
      if (tasksRes.error) throw new Error(tasksRes.error.message);
      if (membersRes.error) throw new Error(membersRes.error.message);

      setIssues((issuesRes.data as ReportedIssueRow[] | null) ?? []);
      setEscalations((escalationsRes.data as IssueEscalation[] | null) ?? []);
      setMeetings((meetingsRes.data as MeetingRecord[] | null) ?? []);
      setTasks((tasksRes.data as CommitteeTask[] | null) ?? []);
      setMembers((membersRes.data as CommitteeMember[] | null) ?? []);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to load committee workspace.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
    !isAdmin && subTab === 'members' ? 'my-tasks' : subTab;

  if (loading) {
    return (
      <Box
        aria-busy="true"
        aria-label="Loading committee workspace"
        sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
      >
        <Skeleton variant="rounded" height={124} sx={{ borderRadius: 3 }} />
        <Skeleton variant="rounded" height={48} sx={{ borderRadius: 2 }} />
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: 3 }} />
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

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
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
            <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
              <SummaryMetric label="Open issues" value={summaryCounts.openIssues} highlight="primary" />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
              <SummaryMetric
                label="Never escalated"
                value={summaryCounts.neverEscalated}
                highlight="error"
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
              <SummaryMetric
                label="Overdue follow-ups"
                value={summaryCounts.overdueFollowUps}
                highlight="warning"
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 6, md: 2.4 }}>
              <SummaryMetric
                label="My open tasks"
                value={summaryCounts.myOpenTasks}
                highlight="primary"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
              <SummaryMetric
                label="Tasks overdue"
                value={summaryCounts.tasksOverdue}
                highlight="error"
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card sx={{ overflow: 'hidden' }}>
        <Tabs
          value={activeSubTab}
          onChange={(_, next: CommitteeSubTab) => onSubTabChange(next)}
          aria-label="Committee workspace sections"
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            px: { xs: 1, sm: 2 },
            borderBottom: '1px solid rgba(145, 158, 171, 0.16)',
            minHeight: 48,
            '& .MuiTab-root': {
              minHeight: 48,
              textTransform: 'none',
              fontWeight: 600,
            },
          }}
        >
          <Tab
            icon={<TaskAltOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="My Tasks"
            value="my-tasks"
          />
          <Tab
            icon={<ListAltOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="All Tasks"
            value="all-tasks"
          />
          <Tab
            icon={<HistoryOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Case Follow-ups"
            value="follow-ups"
          />
          <Tab
            icon={<EventNoteOutlined sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Meetings"
            value="meetings"
          />
          {isAdmin && (
            <Tab
              icon={<GroupOutlined sx={{ fontSize: 18 }} />}
              iconPosition="start"
              label="Members"
              value="members"
            />
          )}
        </Tabs>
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

      {activeSubTab === 'members' && isAdmin && (
        <MembersPanel
          currentMember={member}
          members={members}
          onMembersChanged={() => loadWorkspaceData(true)}
        />
      )}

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
