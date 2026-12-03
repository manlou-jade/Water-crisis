import { useMemo, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PrivacyTipOutlined from '@mui/icons-material/PrivacyTipOutlined';
import { formatJHBDateOnly, formatMemberDisplayName } from '../../lib/committeeUtils';
import { exportCsvWithLog } from '../../lib/csvExport';
import { supabase } from '../../lib/supabase';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type CommitteeMember,
  type CommitteeTask,
  type MeetingRecord,
  type ReportedIssueRow,
  type TaskPriority,
  type TaskStatus,
} from '../../types/committee';

interface AllTasksPanelProps {
  tasks: CommitteeTask[];
  members: CommitteeMember[];
  meetings: MeetingRecord[];
  issues: ReportedIssueRow[];
  isAdmin: boolean;
  onTasksChanged: () => Promise<void> | void;
  onOpenIssue?: (issue: ReportedIssueRow) => void;
}

interface TaskFormState {
  title: string;
  description: string;
  assigned_to: string;
  due_date: string;
  priority: TaskPriority;
  status: TaskStatus;
  meeting_id: string;
  issue_id: string;
  notes: string;
}

const EMPTY_TASK_FORM: TaskFormState = {
  title: '',
  description: '',
  assigned_to: '',
  due_date: '',
  priority: 'Normal',
  status: 'To do',
  meeting_id: '',
  issue_id: '',
  notes: '',
};

export function AllTasksPanel({
  tasks,
  members,
  meetings,
  issues,
  isAdmin,
  onTasksChanged,
  onOpenIssue,
}: AllTasksPanelProps) {
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [meetingFilter, setMeetingFilter] = useState<string>('all');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CommitteeTask | null>(null);
  const [form, setForm] = useState<TaskFormState>(EMPTY_TASK_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteTask, setConfirmDeleteTask] = useState<CommitteeTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [panelFeedback, setPanelFeedback] = useState<{
    severity: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);

  const membersById = useMemo(() => {
    const map = new Map<string, CommitteeMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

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

  const issuesWithUuid = useMemo(
    () => issues.filter((iss) => iss.id !== undefined && iss.id !== null),
    [issues]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (assigneeFilter === 'unassigned' && t.assigned_to !== null) return false;
      if (assigneeFilter !== 'all' && assigneeFilter !== 'unassigned' && t.assigned_to !== assigneeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (meetingFilter !== 'all' && t.meeting_id !== meetingFilter) return false;
      return true;
    });
  }, [tasks, assigneeFilter, statusFilter, priorityFilter, meetingFilter]);

  const openNewDialog = () => {
    setEditingTask(null);
    setForm(EMPTY_TASK_FORM);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (task: CommitteeTask) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description ?? '',
      assigned_to: task.assigned_to ?? '',
      due_date: task.due_date ?? '',
      priority: task.priority,
      status: task.status,
      meeting_id: task.meeting_id ?? '',
      issue_id: task.issue_id ?? '',
      notes: task.notes ?? '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSaveTask = async (e: FormEvent) => {
    e.preventDefault();
    const titleTrimmed = form.title.trim();
    if (!titleTrimmed) {
      setFormError('Task title is required.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setPanelFeedback(null);

    try {
      const payload = {
        title: titleTrimmed,
        description: form.description.trim() || null,
        assigned_to: form.assigned_to || null,
        due_date: form.due_date.trim() || null,
        priority: form.priority,
        status: form.status,
        meeting_id: form.meeting_id || null,
        issue_id: form.issue_id || null,
        notes: form.notes.trim() || null,
      };

      if (editingTask) {
        const { error } = await supabase.from('tasks').update(payload).eq('id', editingTask.id);
        if (error) throw new Error(error.message || 'Could not update task.');
        setPanelFeedback({ severity: 'success', text: `Updated task "${titleTrimmed}".` });
      } else {
        const { error } = await supabase.from('tasks').insert(payload);
        if (error) throw new Error(error.message || 'Could not create task.');
        setPanelFeedback({ severity: 'success', text: `Created task "${titleTrimmed}".` });
      }

      setDialogOpen(false);
      await onTasksChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!confirmDeleteTask) return;
    setDeleting(true);
    setPanelFeedback(null);
    try {
      const { error } = await supabase.from('tasks').delete().eq('id', confirmDeleteTask.id);
      if (error) throw new Error(error.message || 'Could not delete task.');
      setPanelFeedback({
        severity: 'success',
        text: `Deleted task "${confirmDeleteTask.title}".`,
      });
      setConfirmDeleteTask(null);
      await onTasksChanged();
    } catch (err) {
      setPanelFeedback({
        severity: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete task.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportTasks = async () => {
    setPanelFeedback(null);
    const exportRows = filteredTasks.map((t) => {
      const assignee = t.assigned_to ? membersById.get(t.assigned_to) : undefined;
      const meeting = t.meeting_id ? meetingsById.get(t.meeting_id) : undefined;
      const issue = t.issue_id ? issuesById.get(t.issue_id) : undefined;
      return {
        Title: t.title,
        Description: t.description ?? '',
        Assignee: assignee
          ? formatMemberDisplayName(assignee)
          : t.assigned_to
            ? 'Assigned (Committee)'
            : 'Unassigned',
        Status: t.status,
        Priority: t.priority,
        'Due Date': t.due_date ? formatJHBDateOnly(t.due_date) : '',
        Meeting: meeting ? `${meeting.title} (${formatJHBDateOnly(meeting.meeting_date)})` : '',
        'Linked Issue Ref': issue?.ref_no ?? '',
        'Linked Issue Address': issue?.address ?? '',
        Notes: t.notes ?? '',
        'Created By': t.created_by_name ?? '',
      };
    });

    const { logWarning } = await exportCsvWithLog({
      exportType: 'tasks',
      filenamePrefix: 'water_watch_tasks',
      rows: exportRows,
      filters: {
        assignee: assigneeFilter,
        status: statusFilter,
        priority: priorityFilter,
        meeting_id: meetingFilter,
      },
    });

    if (logWarning) {
      setPanelFeedback({ severity: 'warning', text: logWarning });
    }
  };

  const selectedIssueOption = useMemo(
    () => (form.issue_id ? issuesWithUuid.find((i) => String(i.id) === form.issue_id) ?? null : null),
    [form.issue_id, issuesWithUuid]
  );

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
              <Typography variant="h6">All Committee Tasks</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Showing {filteredTasks.length} of {tasks.length} tasks
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<DownloadRounded />}
                onClick={handleExportTasks}
                disabled={filteredTasks.length === 0}
                sx={{ minHeight: 44 }}
              >
                Export tasks (CSV)
              </Button>
              {isAdmin && (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<AddRounded />}
                  onClick={openNewDialog}
                  sx={{ minHeight: 44 }}
                >
                  New Task
                </Button>
              )}
            </Box>
          </Box>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.75,
              mb: 2,
              px: 1.5,
              py: 0.75,
              borderRadius: 1.5,
              bgcolor: '#F9FAFB',
              border: '1px solid rgba(145, 158, 171, 0.2)',
            }}
          >
            <PrivacyTipOutlined sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }} />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              Contains residents&apos; personal information. Share only with committee members who
              need it.
            </Typography>
          </Box>

          <Grid container spacing={1.5}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl size="small" fullWidth>
                <InputLabel id="filter-task-assignee">Assignee</InputLabel>
                <Select
                  labelId="filter-task-assignee"
                  label="Assignee"
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                >
                  <MenuItem value="all">All assignees</MenuItem>
                  <MenuItem value="unassigned">Unassigned</MenuItem>
                  {members.map((m) => (
                    <MenuItem key={m.user_id} value={m.user_id}>
                      {formatMemberDisplayName(m)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 6, sm: 6, md: 3 }}>
              <FormControl size="small" fullWidth>
                <InputLabel id="filter-task-status">Status</InputLabel>
                <Select
                  labelId="filter-task-status"
                  label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <MenuItem value="all">All statuses</MenuItem>
                  {TASK_STATUSES.map((st) => (
                    <MenuItem key={st} value={st}>
                      {st}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 6, sm: 6, md: 3 }}>
              <FormControl size="small" fullWidth>
                <InputLabel id="filter-task-priority">Priority</InputLabel>
                <Select
                  labelId="filter-task-priority"
                  label="Priority"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                >
                  <MenuItem value="all">All priorities</MenuItem>
                  {TASK_PRIORITIES.map((pr) => (
                    <MenuItem key={pr} value={pr}>
                      {pr}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl size="small" fullWidth>
                <InputLabel id="filter-task-meeting">Meeting</InputLabel>
                <Select
                  labelId="filter-task-meeting"
                  label="Meeting"
                  value={meetingFilter}
                  onChange={(e) => setMeetingFilter(e.target.value)}
                >
                  <MenuItem value="all">All meetings</MenuItem>
                  {meetings.map((m) => (
                    <MenuItem key={m.id} value={m.id}>
                      {formatJHBDateOnly(m.meeting_date)} — {m.title}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          {panelFeedback && (
            <Alert severity={panelFeedback.severity} sx={{ mt: 2 }}>
              {panelFeedback.text}
            </Alert>
          )}
        </CardContent>
      </Card>

      {filteredTasks.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 5, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {tasks.length === 0
                ? 'No tasks created yet.'
                : 'No tasks match the selected filters.'}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="small" aria-label="All committee tasks" sx={{ minWidth: 920 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: '#F4F6F8' }}>
                  <TableCell sx={{ fontWeight: 700 }}>Task</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Assignee</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Priority</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Due Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Meeting / Issue</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Notes</TableCell>
                  {isAdmin && (
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Actions</TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredTasks.map((task) => {
                  const assignee = task.assigned_to ? membersById.get(task.assigned_to) : undefined;
                  const meeting = task.meeting_id ? meetingsById.get(task.meeting_id) : undefined;
                  const issue = task.issue_id ? issuesById.get(task.issue_id) : undefined;

                  return (
                    <TableRow key={task.id} hover sx={{ '& td': { verticalAlign: 'top', py: 1.5 } }}>
                      <TableCell sx={{ minWidth: 220 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {task.title}
                        </Typography>
                        {task.description && (
                          <Typography
                            variant="caption"
                            sx={{ color: 'text.secondary', display: 'block', whiteSpace: 'pre-line' }}
                          >
                            {task.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {assignee
                          ? formatMemberDisplayName(assignee)
                          : task.assigned_to
                            ? 'Assigned (Committee)'
                            : 'Unassigned'}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip
                          size="small"
                          label={task.status}
                          color={
                            task.status === 'Done'
                              ? 'success'
                              : task.status === 'Blocked'
                                ? 'error'
                                : task.status === 'In progress'
                                  ? 'primary'
                                  : 'default'
                          }
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip
                          size="small"
                          label={task.priority}
                          color={task.priority === 'High' ? 'error' : 'default'}
                          variant={task.priority === 'High' ? 'filled' : 'outlined'}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {task.due_date ? formatJHBDateOnly(task.due_date) : '—'}
                      </TableCell>
                      <TableCell sx={{ minWidth: 180 }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                          {meeting && (
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              Meeting: {meeting.title} ({formatJHBDateOnly(meeting.meeting_date)})
                            </Typography>
                          )}
                          {issue && (
                            <Button
                              size="small"
                              variant="text"
                              onClick={() => onOpenIssue?.(issue)}
                              sx={{ minHeight: 32, px: 0.75, fontSize: '0.75rem' }}
                            >
                              Issue: {issue.ref_no || 'View'}
                            </Button>
                          )}
                          {!meeting && !issue && '—'}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ minWidth: 160, whiteSpace: 'pre-line' }}>
                        {task.notes || '—'}
                      </TableCell>
                      {isAdmin && (
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Box sx={{ display: 'flex', gap: 0.5 }}>
                            <IconButton
                              size="small"
                              aria-label={`Edit task ${task.title}`}
                              onClick={() => openEditDialog(task)}
                              sx={{ minWidth: 40, minHeight: 40 }}
                            >
                              <EditOutlined fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={`Delete task ${task.title}`}
                              onClick={() => setConfirmDeleteTask(task)}
                              sx={{ minWidth: 40, minHeight: 40 }}
                            >
                              <DeleteOutlineRounded fontSize="small" />
                            </IconButton>
                          </Box>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={dialogOpen} onClose={() => !saving && setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Typography variant="h6" component="span">
            {editingTask ? 'Edit Task' : 'New Committee Task'}
          </Typography>
          <IconButton aria-label="Close task dialog" onClick={() => !saving && setDialogOpen(false)} size="small">
            <CloseRounded fontSize="small" />
          </IconButton>
        </DialogTitle>
        <Box component="form" onSubmit={handleSaveTask}>
          <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {formError && <Alert severity="error">{formError}</Alert>}

            <TextField
              label="Task title"
              size="small"
              required
              fullWidth
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              disabled={saving}
            />

            <TextField
              label="Description"
              size="small"
              multiline
              minRows={2}
              fullWidth
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              disabled={saving}
            />

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="task-form-assignee">Assignee</InputLabel>
                  <Select
                    labelId="task-form-assignee"
                    label="Assignee"
                    value={form.assigned_to}
                    disabled={saving}
                    onChange={(e) => setForm((p) => ({ ...p, assigned_to: e.target.value }))}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {activeMembers.map((m) => (
                      <MenuItem key={m.user_id} value={m.user_id}>
                        {formatMemberDisplayName(m)}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Due date"
                  type="date"
                  size="small"
                  fullWidth
                  value={form.due_date}
                  onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
                  disabled={saving}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>

              <Grid size={{ xs: 6 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="task-form-priority">Priority</InputLabel>
                  <Select
                    labelId="task-form-priority"
                    label="Priority"
                    value={form.priority}
                    disabled={saving}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, priority: e.target.value as TaskPriority }))
                    }
                  >
                    {TASK_PRIORITIES.map((pr) => (
                      <MenuItem key={pr} value={pr}>
                        {pr}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={{ xs: 6 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="task-form-status">Status</InputLabel>
                  <Select
                    labelId="task-form-status"
                    label="Status"
                    value={form.status}
                    disabled={saving}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value as TaskStatus }))
                    }
                  >
                    {TASK_STATUSES.map((st) => (
                      <MenuItem key={st} value={st}>
                        {st}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>

            <FormControl size="small" fullWidth>
              <InputLabel id="task-form-meeting">Linked Meeting (optional)</InputLabel>
              <Select
                labelId="task-form-meeting"
                label="Linked Meeting (optional)"
                value={form.meeting_id}
                disabled={saving}
                onChange={(e) => setForm((p) => ({ ...p, meeting_id: e.target.value }))}
              >
                <MenuItem value="">None</MenuItem>
                {meetings.map((m) => (
                  <MenuItem key={m.id} value={m.id}>
                    {formatJHBDateOnly(m.meeting_date)} — {m.title}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Autocomplete
              size="small"
              options={issuesWithUuid}
              value={selectedIssueOption}
              disabled={saving}
              onChange={(_, val) =>
                setForm((p) => ({ ...p, issue_id: val?.id ? String(val.id) : '' }))
              }
              getOptionLabel={(opt) =>
                `${opt.ref_no || 'No Ref'} — ${opt.address || 'No address'}`
              }
              isOptionEqualToValue={(opt, val) => String(opt.id) === String(val.id)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Linked Issue (optional — search by Ref No. or Address)"
                />
              )}
            />

            <TextField
              label="Notes"
              size="small"
              multiline
              minRows={2}
              fullWidth
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              disabled={saving}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setDialogOpen(false)} disabled={saving} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : editingTask ? 'Save Task' : 'Create Task'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(confirmDeleteTask)}
        onClose={() => !deleting && setConfirmDeleteTask(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Delete Task</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Are you sure you want to delete &quot;{confirmDeleteTask?.title}&quot;? This cannot be
            undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteTask(null)} disabled={deleting} color="inherit">
            Cancel
          </Button>
          <Button onClick={handleDeleteTask} disabled={deleting} color="error" variant="contained">
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
