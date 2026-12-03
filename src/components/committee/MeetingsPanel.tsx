import { useMemo, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import {
  COMMITTEE_DRIVE_FOLDER_URL,
  formatJHBDateOnly,
  formatMemberDisplayName,
  getTodayDateKeyJHB,
  isValidHttpsUrl,
} from '../../lib/committeeUtils';
import { supabase } from '../../lib/supabase';
import type {
  CommitteeMember,
  CommitteeTask,
  MeetingRecord,
} from '../../types/committee';

interface MeetingsPanelProps {
  meetings: MeetingRecord[];
  tasks: CommitteeTask[];
  members: CommitteeMember[];
  isAdmin: boolean;
  onMeetingsChanged: () => Promise<void> | void;
}

interface MeetingFormState {
  meeting_date: string;
  title: string;
  minutes_url: string;
  notes: string;
}

export function MeetingsPanel({
  meetings,
  tasks,
  members,
  isAdmin,
  onMeetingsChanged,
}: MeetingsPanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<MeetingRecord | null>(null);
  const [form, setForm] = useState<MeetingFormState>({
    meeting_date: getTodayDateKeyJHB(),
    title: '',
    minutes_url: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    severity: 'success' | 'error';
    text: string;
  } | null>(null);

  const membersById = useMemo(() => {
    const map = new Map<string, CommitteeMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const tasksByMeeting = useMemo(() => {
    const map = new Map<string, CommitteeTask[]>();
    for (const t of tasks) {
      if (!t.meeting_id) continue;
      const list = map.get(t.meeting_id) ?? [];
      list.push(t);
      map.set(t.meeting_id, list);
    }
    return map;
  }, [tasks]);

  const sortedMeetings = useMemo(
    () => [...meetings].sort((a, b) => b.meeting_date.localeCompare(a.meeting_date)),
    [meetings]
  );

  const openAddDialog = () => {
    setEditingMeeting(null);
    setForm({
      meeting_date: getTodayDateKeyJHB(),
      title: '',
      minutes_url: '',
      notes: '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (meeting: MeetingRecord) => {
    setEditingMeeting(meeting);
    setForm({
      meeting_date: meeting.meeting_date,
      title: meeting.title,
      minutes_url: meeting.minutes_url ?? '',
      notes: meeting.notes ?? '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSaveMeeting = async (e: FormEvent) => {
    e.preventDefault();
    const titleTrimmed = form.title.trim();
    const dateTrimmed = form.meeting_date.trim();
    const minutesTrimmed = form.minutes_url.trim();

    if (!titleTrimmed || !dateTrimmed) {
      setFormError('Meeting date and title are required.');
      return;
    }
    if (minutesTrimmed && !isValidHttpsUrl(minutesTrimmed)) {
      setFormError('Minutes URL must start with https://');
      return;
    }

    setSaving(true);
    setFormError(null);
    setFeedback(null);

    try {
      const payload = {
        meeting_date: dateTrimmed,
        title: titleTrimmed,
        minutes_url: minutesTrimmed || null,
        notes: form.notes.trim() || null,
      };

      if (editingMeeting) {
        const { error } = await supabase
          .from('meetings')
          .update(payload)
          .eq('id', editingMeeting.id);
        if (error) throw new Error(error.message || 'Could not update meeting.');
        setFeedback({ severity: 'success', text: `Updated meeting "${titleTrimmed}".` });
      } else {
        const { error } = await supabase.from('meetings').insert(payload);
        if (error) throw new Error(error.message || 'Could not add meeting.');
        setFeedback({ severity: 'success', text: `Added meeting "${titleTrimmed}".` });
      }

      setDialogOpen(false);
      await onMeetingsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save meeting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Card>
        <CardContent
          sx={{
            p: { xs: 2, sm: 2.5 },
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box>
            <Typography variant="h6">Committee Meetings &amp; Minutes</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Minutes links and action items from each committee meeting (newest first).
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <Button
              variant="outlined"
              size="small"
              href={COMMITTEE_DRIVE_FOLDER_URL}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={<FolderOutlined />}
              endIcon={<OpenInNewRounded sx={{ fontSize: 16 }} />}
              sx={{ minHeight: 44 }}
            >
              Committee Google Drive
            </Button>
            {isAdmin && (
              <Button
                variant="contained"
                size="small"
                startIcon={<AddRounded />}
                onClick={openAddDialog}
                sx={{ minHeight: 44 }}
              >
                Add Meeting
              </Button>
            )}
          </Box>
        </CardContent>
      </Card>

      {feedback && <Alert severity={feedback.severity}>{feedback.text}</Alert>}

      {sortedMeetings.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 5, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              No committee meetings recorded yet.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {sortedMeetings.map((meeting) => {
            const linkedTasks = tasksByMeeting.get(meeting.id) ?? [];
            const validMinutesUrl = isValidHttpsUrl(meeting.minutes_url);

            return (
              <Card key={meeting.id}>
                <CardContent sx={{ p: { xs: 2, sm: 2.75 } }}>
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 1.5,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                      <EventNoteOutlined sx={{ color: 'primary.main', mt: 0.25 }} aria-hidden="true" />
                      <Box>
                        <Typography variant="h6" sx={{ fontSize: '1.0625rem' }}>
                          {meeting.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {formatJHBDateOnly(meeting.meeting_date)}
                          {meeting.created_by_name ? ` · Added by ${meeting.created_by_name}` : ''}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                      {validMinutesUrl && meeting.minutes_url && (
                        <Button
                          variant="outlined"
                          size="small"
                          href={meeting.minutes_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          endIcon={<OpenInNewRounded sx={{ fontSize: 16 }} />}
                          sx={{ minHeight: 44 }}
                        >
                          Open minutes
                        </Button>
                      )}
                      {isAdmin && (
                        <IconButton
                          aria-label={`Edit meeting ${meeting.title}`}
                          onClick={() => openEditDialog(meeting)}
                          sx={{ minWidth: 44, minHeight: 44 }}
                        >
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      )}
                    </Box>
                  </Box>

                  {meeting.notes && (
                    <Typography
                      variant="body2"
                      sx={{ mt: 1.5, color: 'text.secondary', whiteSpace: 'pre-line' }}
                    >
                      {meeting.notes}
                    </Typography>
                  )}

                  <Divider sx={{ my: 2 }} />

                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                    Tasks from this meeting ({linkedTasks.length})
                  </Typography>

                  {linkedTasks.length === 0 ? (
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      No tasks linked to this meeting yet.
                    </Typography>
                  ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {linkedTasks.map((task) => {
                        const assignee = task.assigned_to
                          ? membersById.get(task.assigned_to)
                          : undefined;
                        return (
                          <Box
                            key={task.id}
                            sx={{
                              px: 1.5,
                              py: 1,
                              borderRadius: 2,
                              bgcolor: '#F9FAFB',
                              border: '1px solid rgba(145, 158, 171, 0.2)',
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 1,
                            }}
                          >
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {task.title}
                              </Typography>
                              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                Owner:{' '}
                                {assignee
                                  ? formatMemberDisplayName(assignee)
                                  : task.assigned_to
                                    ? 'Assigned (Committee)'
                                    : 'Unassigned'}
                                {task.due_date ? ` · Due ${formatJHBDateOnly(task.due_date)}` : ''}
                              </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                              <Chip size="small" label={task.priority} variant="outlined" />
                              <Chip
                                size="small"
                                label={task.status}
                                color={task.status === 'Done' ? 'success' : 'default'}
                              />
                            </Box>
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      <Dialog open={dialogOpen} onClose={() => !saving && setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6" component="span">
            {editingMeeting ? 'Edit Meeting' : 'Add Meeting'}
          </Typography>
          <IconButton
            aria-label="Close meeting dialog"
            onClick={() => !saving && setDialogOpen(false)}
            size="small"
          >
            <CloseRounded fontSize="small" />
          </IconButton>
        </DialogTitle>
        <Box component="form" onSubmit={handleSaveMeeting}>
          <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {formError && <Alert severity="error">{formError}</Alert>}

            <TextField
              label="Meeting date"
              type="date"
              size="small"
              required
              fullWidth
              value={form.meeting_date}
              onChange={(e) => setForm((p) => ({ ...p, meeting_date: e.target.value }))}
              disabled={saving}
              slotProps={{ inputLabel: { shrink: true } }}
            />

            <TextField
              label="Meeting title"
              size="small"
              required
              fullWidth
              placeholder="e.g. Monthly Crisis Committee Review"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              disabled={saving}
            />

            <TextField
              label="Google Drive Minutes URL (must start with https://)"
              size="small"
              fullWidth
              placeholder="https://drive.google.com/..."
              value={form.minutes_url}
              onChange={(e) => setForm((p) => ({ ...p, minutes_url: e.target.value }))}
              disabled={saving}
            />

            <TextField
              label="Summary / Notes"
              size="small"
              multiline
              minRows={3}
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
              {saving ? 'Saving...' : editingMeeting ? 'Save Meeting' : 'Add Meeting'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
