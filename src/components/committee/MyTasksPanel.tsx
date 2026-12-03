import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import ReportProblemOutlined from '@mui/icons-material/ReportProblemOutlined';
import SaveRounded from '@mui/icons-material/SaveRounded';
import {
  addDaysToDateKey,
  formatJHBDateOnly,
  getTodayDateKeyJHB,
  isValidHttpsUrl,
} from '../../lib/committeeUtils';
import { supabase } from '../../lib/supabase';
import {
  TASK_STATUSES,
  type CommitteeMember,
  type CommitteeTask,
  type MeetingRecord,
  type ReportedIssueRow,
  type TaskPriority,
  type TaskStatus,
} from '../../types/committee';

interface MyTasksPanelProps {
  member: CommitteeMember;
  tasks: CommitteeTask[];
  meetingsById: Map<string, MeetingRecord>;
  issuesById: Map<string, ReportedIssueRow>;
  onTaskUpdated: () => Promise<void> | void;
  onOpenIssue?: (issue: ReportedIssueRow) => void;
}

function getPriorityChipProps(priority: TaskPriority) {
  if (priority === 'High') {
    return { color: 'error' as const, variant: 'filled' as const };
  }
  if (priority === 'Low') {
    return { color: 'default' as const, variant: 'outlined' as const };
  }
  return { color: 'primary' as const, variant: 'outlined' as const };
}

export function MyTasksPanel({
  member,
  tasks,
  meetingsById,
  issuesById,
  onTaskUpdated,
  onOpenIssue,
}: MyTasksPanelProps) {
  const [drafts, setDrafts] = useState<Record<string, { status: TaskStatus; notes: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<
    Record<string, { severity: 'success' | 'error'; text: string }>
  >({});

  const myTasks = useMemo(
    () => tasks.filter((t) => t.assigned_to === member.user_id),
    [tasks, member.user_id]
  );

  const grouped = useMemo(() => {
    const todayKey = getTodayDateKeyJHB();
    const soonCutoffKey = addDaysToDateKey(todayKey, 7);

    const overdue: CommitteeTask[] = [];
    const dueSoon: CommitteeTask[] = [];
    const later: CommitteeTask[] = [];
    const done: CommitteeTask[] = [];

    for (const task of myTasks) {
      if (task.status === 'Done') {
        done.push(task);
        continue;
      }
      if (task.due_date && task.due_date < todayKey) {
        overdue.push(task);
      } else if (task.due_date && task.due_date <= soonCutoffKey) {
        dueSoon.push(task);
      } else {
        later.push(task);
      }
    }

    const byDueDate = (a: CommitteeTask, b: CommitteeTask) => {
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.due_date) return -1;
      if (b.due_date) return 1;
      return b.created_at.localeCompare(a.created_at);
    };

    overdue.sort(byDueDate);
    dueSoon.sort(byDueDate);
    later.sort(byDueDate);
    done.sort((a, b) => (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at));

    return [
      { key: 'overdue', title: 'Overdue', accent: '#C2410C', bg: '#FFF7F3', items: overdue },
      { key: 'due-soon', title: 'Due soon (next 7 days)', accent: '#B76E00', bg: '#FFFDF2', items: dueSoon },
      { key: 'later', title: 'Later / No due date', accent: '#0068A8', bg: '#FFFFFF', items: later },
      { key: 'done', title: 'Done', accent: '#007867', bg: '#F4FBF9', items: done },
    ];
  }, [myTasks]);

  const getDraft = (task: CommitteeTask) =>
    drafts[task.id] ?? { status: task.status, notes: task.notes ?? '' };

  const handleFieldChange = (
    task: CommitteeTask,
    field: 'status' | 'notes',
    value: string
  ) => {
    setDrafts((prev) => {
      const current = prev[task.id] ?? { status: task.status, notes: task.notes ?? '' };
      return {
        ...prev,
        [task.id]: {
          ...current,
          [field]: value,
        },
      };
    });
    setFeedbackById((prev) => {
      if (!prev[task.id]) return prev;
      const next = { ...prev };
      delete next[task.id];
      return next;
    });
  };

  const handleSaveTask = async (task: CommitteeTask) => {
    const draft = getDraft(task);
    setSavingId(task.id);
    setFeedbackById((prev) => {
      const next = { ...prev };
      delete next[task.id];
      return next;
    });

    try {
      const { error } = await supabase
        .from('tasks')
        .update({
          status: draft.status,
          notes: draft.notes.trim() || null,
        })
        .eq('id', task.id);

      if (error) {
        throw new Error(error.message || 'Could not update task.');
      }

      setDrafts((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      setFeedbackById((prev) => ({
        ...prev,
        [task.id]: { severity: 'success', text: 'Saved' },
      }));
      await onTaskUpdated();
    } catch (err) {
      setFeedbackById((prev) => ({
        ...prev,
        [task.id]: {
          severity: 'error',
          text: err instanceof Error ? err.message : 'Save failed',
        },
      }));
    } finally {
      setSavingId(null);
    }
  };

  if (myTasks.length === 0) {
    return (
      <Card>
        <CardContent sx={{ py: 5, textAlign: 'center' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
            No tasks assigned to you yet
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75 }}>
            Tasks assigned to you from committee meetings or issue escalations will appear here.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {grouped.map((group) => {
        if (group.items.length === 0) return null;
        return (
          <Box key={group.key} component="section" aria-label={group.title}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: group.accent }}>
                {group.title}
              </Typography>
              <Chip label={group.items.length} size="small" />
            </Box>

            <Grid container spacing={2}>
              {group.items.map((task) => {
                const draft = getDraft(task);
                const isDirty = Boolean(drafts[task.id]);
                const isSaving = savingId === task.id;
                const feedback = feedbackById[task.id];
                const meeting = task.meeting_id ? meetingsById.get(task.meeting_id) : undefined;
                const issue = task.issue_id ? issuesById.get(task.issue_id) : undefined;
                const priorityProps = getPriorityChipProps(task.priority);

                return (
                  <Grid key={task.id} size={{ xs: 12, md: 6 }}>
                    <Card
                      sx={{
                        height: '100%',
                        bgcolor: group.bg,
                        border: '1px solid rgba(145, 158, 171, 0.24)',
                      }}
                    >
                      <CardContent sx={{ p: { xs: 2, sm: 2.5 }, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: 1,
                          }}
                        >
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                            {task.title}
                          </Typography>
                          <Chip label={task.priority} size="small" {...priorityProps} />
                        </Box>

                        {task.description && (
                          <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
                            {task.description}
                          </Typography>
                        )}

                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={
                              task.due_date
                                ? `Due: ${formatJHBDateOnly(task.due_date)}`
                                : 'No due date'
                            }
                          />

                          {meeting && (
                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                              <Chip
                                size="small"
                                icon={<EventNoteOutlined />}
                                label={`${meeting.title} (${formatJHBDateOnly(meeting.meeting_date)})`}
                                variant="outlined"
                              />
                              {isValidHttpsUrl(meeting.minutes_url) && meeting.minutes_url && (
                                <Button
                                  size="small"
                                  href={meeting.minutes_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  endIcon={<OpenInNewRounded sx={{ fontSize: 14 }} />}
                                  sx={{ minHeight: 36, px: 1 }}
                                >
                                  Minutes
                                </Button>
                              )}
                            </Box>
                          )}

                          {issue && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="primary"
                              startIcon={<ReportProblemOutlined sx={{ fontSize: 16 }} />}
                              onClick={() => onOpenIssue?.(issue)}
                              sx={{ minHeight: 36 }}
                            >
                              Issue {issue.ref_no || 'Record'}
                            </Button>
                          )}
                        </Box>

                        <Box
                          sx={{
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            gap: 1.5,
                            mt: 0.5,
                          }}
                        >
                          <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 160 }, bgcolor: '#FFFFFF' }}>
                            <InputLabel id={`my-task-status-${task.id}`}>Status</InputLabel>
                            <Select
                              labelId={`my-task-status-${task.id}`}
                              label="Status"
                              value={draft.status}
                              disabled={isSaving}
                              onChange={(e) => handleFieldChange(task, 'status', e.target.value)}
                              sx={{ minHeight: 44 }}
                            >
                              {TASK_STATUSES.map((st) => (
                                <MenuItem key={st} value={st}>
                                  {st}
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>

                          <TextField
                            size="small"
                            label="Progress notes"
                            multiline
                            minRows={1}
                            maxRows={3}
                            fullWidth
                            disabled={isSaving}
                            value={draft.notes}
                            onChange={(e) => handleFieldChange(task, 'notes', e.target.value)}
                            sx={{ bgcolor: '#FFFFFF' }}
                          />
                        </Box>

                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                          }}
                        >
                          <Box sx={{ flex: 1 }}>
                            {feedback && (
                              <Alert severity={feedback.severity} sx={{ py: 0, px: 1.25 }}>
                                {feedback.text}
                              </Alert>
                            )}
                          </Box>
                          <Button
                            variant="contained"
                            size="small"
                            disabled={!isDirty || isSaving}
                            startIcon={<SaveRounded />}
                            onClick={() => handleSaveTask(task)}
                            sx={{ minHeight: 44, px: 2 }}
                          >
                            {isSaving ? 'Saving...' : 'Save'}
                          </Button>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          </Box>
        );
      })}
    </Box>
  );
}
