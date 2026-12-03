import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import SendRounded from '@mui/icons-material/SendRounded';
import { formatJHBDateOnly, formatMemberDisplayName } from '../lib/committeeUtils';
import { supabase } from '../lib/supabase';
import {
  ESCALATION_CHANNELS,
  type CommitteeMember,
  type EscalationChannel,
  type IssueEscalation,
  type ReportedIssueRow,
} from '../types/committee';
import { formatJHBDateTime } from '../utils/time';

interface IssueEscalationDialogProps {
  open: boolean;
  issue: ReportedIssueRow | null;
  members: CommitteeMember[];
  isAdmin: boolean;
  onClose: () => void;
  onEscalationSaved: (updatedIssue?: ReportedIssueRow) => void;
}

interface EscalationFormState {
  channel: EscalationChannel;
  escalated_to: string;
  contact_person: string;
  summary: string;
  outcome: string;
  new_reference_no: string;
  next_follow_up_on: string;
}

const EMPTY_FORM: EscalationFormState = {
  channel: 'Phone',
  escalated_to: '',
  contact_person: '',
  summary: '',
  outcome: '',
  new_reference_no: '',
  next_follow_up_on: '',
};

export function IssueEscalationDialog({
  open,
  issue,
  members,
  isAdmin,
  onClose,
  onEscalationSaved,
}: IssueEscalationDialogProps) {
  const [escalations, setEscalations] = useState<IssueEscalation[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [form, setForm] = useState<EscalationFormState>(EMPTY_FORM);
  const [alsoMarkEscalated, setAlsoMarkEscalated] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EscalationFormState>(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const issueId = issue?.id ? String(issue.id) : null;
  const isStatusReported = String(issue?.status ?? 'Reported').trim().toLowerCase() === 'reported';

  const loadEscalations = useCallback(async () => {
    if (!issueId) {
      setEscalations([]);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const { data, error } = await supabase
        .from('issue_escalations')
        .select('*')
        .eq('issue_id', issueId)
        .order('escalated_at', { ascending: false });

      if (error) {
        throw new Error(error.message || 'Could not load escalation history.');
      }
      setEscalations((data as IssueEscalation[] | null) ?? []);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to load escalations.');
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  useEffect(() => {
    if (open && issueId) {
      setForm(EMPTY_FORM);
      setAlsoMarkEscalated(true);
      setActionError(null);
      setActionSuccess(null);
      setEditingId(null);
      setConfirmDeleteId(null);
      loadEscalations();
    }
  }, [open, issueId, loadEscalations]);

  const ownerMember = members.find((m) => m.user_id === issue?.assigned_to);

  const handleAddEscalation = async (e: FormEvent) => {
    e.preventDefault();
    if (!issueId || !issue) return;

    const summaryTrimmed = form.summary.trim();
    if (!summaryTrimmed) {
      setActionError('Escalation summary is required.');
      return;
    }

    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { error: insertError } = await supabase.from('issue_escalations').insert({
        issue_id: issueId,
        channel: form.channel,
        escalated_to: form.escalated_to.trim() || null,
        contact_person: form.contact_person.trim() || null,
        summary: summaryTrimmed,
        outcome: form.outcome.trim() || null,
        new_reference_no: form.new_reference_no.trim() || null,
        next_follow_up_on: form.next_follow_up_on.trim() || null,
      });

      if (insertError) {
        throw new Error(insertError.message || 'Failed to log escalation.');
      }

      const issueUpdatePayload: Record<string, unknown> = {
        escalated_to_jw: true,
      };
      if (isStatusReported && alsoMarkEscalated) {
        issueUpdatePayload.status = 'Escalated to JW';
      }

      const { data: updatedIssue, error: issueUpdateError } = await supabase
        .from('reported_issues')
        .update(issueUpdatePayload)
        .eq('id', issueId)
        .select()
        .single();

      if (issueUpdateError) {
        throw new Error(
          `Escalation logged, but updating issue flags failed: ${issueUpdateError.message}`
        );
      }

      setForm(EMPTY_FORM);
      setActionSuccess('Escalation logged.');
      await loadEscalations();
      onEscalationSaved((updatedIssue as ReportedIssueRow) ?? undefined);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save escalation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (esc: IssueEscalation) => {
    setEditingId(esc.id);
    setConfirmDeleteId(null);
    setActionError(null);
    setEditForm({
      channel: esc.channel,
      escalated_to: esc.escalated_to ?? '',
      contact_person: esc.contact_person ?? '',
      summary: esc.summary,
      outcome: esc.outcome ?? '',
      new_reference_no: esc.new_reference_no ?? '',
      next_follow_up_on: esc.next_follow_up_on ?? '',
    });
  };

  const handleSaveEdit = async (escId: string) => {
    const summaryTrimmed = editForm.summary.trim();
    if (!summaryTrimmed) {
      setActionError('Escalation summary is required.');
      return;
    }

    setSavingEdit(true);
    setActionError(null);
    try {
      const { error } = await supabase
        .from('issue_escalations')
        .update({
          channel: editForm.channel,
          escalated_to: editForm.escalated_to.trim() || null,
          contact_person: editForm.contact_person.trim() || null,
          summary: summaryTrimmed,
          outcome: editForm.outcome.trim() || null,
          new_reference_no: editForm.new_reference_no.trim() || null,
          next_follow_up_on: editForm.next_follow_up_on.trim() || null,
        })
        .eq('id', escId);

      if (error) {
        throw new Error(error.message || 'Could not update escalation.');
      }

      setEditingId(null);
      setActionSuccess('Escalation updated.');
      await loadEscalations();
      onEscalationSaved();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update escalation.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteEscalation = async (escId: string) => {
    setDeletingId(escId);
    setActionError(null);
    try {
      const { error } = await supabase.from('issue_escalations').delete().eq('id', escId);
      if (error) {
        throw new Error(error.message || 'Could not delete escalation.');
      }
      setConfirmDeleteId(null);
      setActionSuccess('Escalation removed.');
      await loadEscalations();
      onEscalationSaved();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete escalation.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          pb: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <HistoryOutlined sx={{ color: 'primary.main', fontSize: 22 }} aria-hidden="true" />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="span" sx={{ display: 'block', lineHeight: 1.25 }}>
              Escalation Log {issue?.ref_no ? `· ${issue.ref_no}` : ''}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {issue?.address || 'Resident fault record'}
            </Typography>
          </Box>
        </Box>
        <IconButton aria-label="Close escalation log" onClick={onClose} size="small">
          <CloseRounded fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {issue && (
          <Box
            sx={{
              p: 2,
              borderRadius: 2.5,
              bgcolor: '#F9FAFB',
              border: '1px solid rgba(145, 158, 171, 0.24)',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1,
                mb: 1.5,
              }}
            >
              <Chip label={issue.category || 'Water'} size="small" color="primary" variant="outlined" />
              <Chip label={issue.status || 'Reported'} size="small" />
              {issue.escalated_to_jw && (
                <Chip label="Escalated flag: Yes" size="small" color="warning" variant="outlined" />
              )}
              <Typography variant="caption" sx={{ color: 'text.secondary', ml: 'auto' }}>
                Reported: {formatJHBDateOnly(issue.report_date)}
                {issue.report_time ? ` at ${issue.report_time}` : ''}
              </Typography>
            </Box>

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                  Resident &amp; Contact
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {issue.full_name || issue.resident_initials || '—'}
                  {issue.contact_no ? ` · ${issue.contact_no}` : ''}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                  Ref No. / Meter No. / Owner
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {issue.ref_no || '—'}
                  {issue.meter_no ? ` · Meter ${issue.meter_no}` : ''}
                  {` · Owner: ${
                    ownerMember
                      ? formatMemberDisplayName(ownerMember, false)
                      : issue.assigned_to
                        ? 'Assigned (Committee)'
                        : 'Unassigned'
                  }`}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                  Details of Issue
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                  {issue.details || '—'}
                </Typography>
              </Grid>
              {issue.committee_notes && (
                <Grid size={{ xs: 12 }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                    Committee Notes
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
                    {issue.committee_notes}
                  </Typography>
                </Grid>
              )}
            </Grid>
          </Box>
        )}

        {!issueId ? (
          <Alert severity="warning">
            This row does not have a database UUID yet. Refresh the register before logging
            escalations.
          </Alert>
        ) : (
          <Box
            component="form"
            onSubmit={handleAddEscalation}
            sx={{
              p: 2,
              borderRadius: 2.5,
              border: '1px solid rgba(0, 104, 168, 0.22)',
              bgcolor: '#F0F7FC',
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#004B7A', mb: 1.5 }}>
              Add New Escalation
            </Typography>

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <FormControl size="small" fullWidth sx={{ bgcolor: '#FFFFFF' }}>
                  <InputLabel id="esc-channel-label">Channel</InputLabel>
                  <Select
                    labelId="esc-channel-label"
                    label="Channel"
                    value={form.channel}
                    disabled={submitting}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, channel: e.target.value as EscalationChannel }))
                    }
                  >
                    {ESCALATION_CHANNELS.map((ch) => (
                      <MenuItem key={ch} value={ch}>
                        {ch}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Escalated to"
                  size="small"
                  fullWidth
                  placeholder="e.g. JW Depot / Councillor / CP"
                  value={form.escalated_to}
                  onChange={(e) => setForm((p) => ({ ...p, escalated_to: e.target.value }))}
                  disabled={submitting}
                  sx={{ bgcolor: '#FFFFFF' }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Contact person"
                  size="small"
                  fullWidth
                  placeholder="Name or desk"
                  value={form.contact_person}
                  onChange={(e) => setForm((p) => ({ ...p, contact_person: e.target.value }))}
                  disabled={submitting}
                  sx={{ bgcolor: '#FFFFFF' }}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <TextField
                  label="Summary (required)"
                  size="small"
                  fullWidth
                  required
                  multiline
                  minRows={2}
                  placeholder="What was escalated and asked for?"
                  value={form.summary}
                  onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                  disabled={submitting}
                  sx={{ bgcolor: '#FFFFFF' }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Outcome / Response"
                  size="small"
                  fullWidth
                  multiline
                  minRows={2}
                  placeholder="What came back from JW / City Power?"
                  value={form.outcome}
                  onChange={(e) => setForm((p) => ({ ...p, outcome: e.target.value }))}
                  disabled={submitting}
                  sx={{ bgcolor: '#FFFFFF' }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  label="New reference no."
                  size="small"
                  fullWidth
                  placeholder="Optional"
                  value={form.new_reference_no}
                  onChange={(e) => setForm((p) => ({ ...p, new_reference_no: e.target.value }))}
                  disabled={submitting}
                  sx={{ bgcolor: '#FFFFFF' }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  label="Next follow-up date"
                  type="date"
                  size="small"
                  fullWidth
                  value={form.next_follow_up_on}
                  onChange={(e) => setForm((p) => ({ ...p, next_follow_up_on: e.target.value }))}
                  disabled={submitting}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ bgcolor: '#FFFFFF' }}
                />
              </Grid>
            </Grid>

            {isStatusReported && (
              <FormControlLabel
                sx={{ mt: 1 }}
                control={
                  <Checkbox
                    checked={alsoMarkEscalated}
                    onChange={(e) => setAlsoMarkEscalated(e.target.checked)}
                    disabled={submitting}
                  />
                }
                label={
                  <Typography variant="body2">
                    Also set issue status from &quot;Reported&quot; to &quot;Escalated to JW&quot;
                  </Typography>
                }
              />
            )}

            <Box sx={{ mt: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                disabled={submitting}
                startIcon={<SendRounded />}
                sx={{ minHeight: 44 }}
              >
                {submitting ? 'Logging...' : 'Log Escalation'}
              </Button>
            </Box>
          </Box>
        )}

        {actionError && <Alert severity="error">{actionError}</Alert>}
        {actionSuccess && <Alert severity="success">{actionSuccess}</Alert>}

        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Escalation Timeline ({escalations.length})
          </Typography>

          {loading ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Skeleton variant="rounded" height={88} />
              <Skeleton variant="rounded" height={88} />
            </Box>
          ) : fetchError ? (
            <Alert severity="error">{fetchError}</Alert>
          ) : escalations.length === 0 ? (
            <Box
              sx={{
                py: 3,
                px: 2,
                borderRadius: 2,
                bgcolor: '#F4F6F8',
                textAlign: 'center',
              }}
            >
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                No escalations logged for this issue yet. Use the form above to record the first
                follow-up.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              {escalations.map((esc) => {
                const isEditing = editingId === esc.id;
                const isConfirmDelete = confirmDeleteId === esc.id;

                return (
                  <Box
                    key={esc.id}
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      border: '1px solid rgba(145, 158, 171, 0.24)',
                      bgcolor: '#FFFFFF',
                    }}
                  >
                    {isEditing ? (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        <Grid container spacing={1.5}>
                          <Grid size={{ xs: 12, sm: 4 }}>
                            <FormControl size="small" fullWidth>
                              <InputLabel id={`edit-ch-${esc.id}`}>Channel</InputLabel>
                              <Select
                                labelId={`edit-ch-${esc.id}`}
                                label="Channel"
                                value={editForm.channel}
                                disabled={savingEdit}
                                onChange={(e) =>
                                  setEditForm((p) => ({
                                    ...p,
                                    channel: e.target.value as EscalationChannel,
                                  }))
                                }
                              >
                                {ESCALATION_CHANNELS.map((ch) => (
                                  <MenuItem key={ch} value={ch}>
                                    {ch}
                                  </MenuItem>
                                ))}
                              </Select>
                            </FormControl>
                          </Grid>
                          <Grid size={{ xs: 12, sm: 4 }}>
                            <TextField
                              label="Escalated to"
                              size="small"
                              fullWidth
                              value={editForm.escalated_to}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, escalated_to: e.target.value }))
                              }
                              disabled={savingEdit}
                            />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 4 }}>
                            <TextField
                              label="Contact person"
                              size="small"
                              fullWidth
                              value={editForm.contact_person}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, contact_person: e.target.value }))
                              }
                              disabled={savingEdit}
                            />
                          </Grid>
                          <Grid size={{ xs: 12 }}>
                            <TextField
                              label="Summary"
                              size="small"
                              fullWidth
                              required
                              multiline
                              minRows={2}
                              value={editForm.summary}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, summary: e.target.value }))
                              }
                              disabled={savingEdit}
                            />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField
                              label="Outcome"
                              size="small"
                              fullWidth
                              multiline
                              minRows={2}
                              value={editForm.outcome}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, outcome: e.target.value }))
                              }
                              disabled={savingEdit}
                            />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 3 }}>
                            <TextField
                              label="New reference no."
                              size="small"
                              fullWidth
                              value={editForm.new_reference_no}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, new_reference_no: e.target.value }))
                              }
                              disabled={savingEdit}
                            />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 3 }}>
                            <TextField
                              label="Next follow-up"
                              type="date"
                              size="small"
                              fullWidth
                              value={editForm.next_follow_up_on}
                              onChange={(e) =>
                                setEditForm((p) => ({
                                  ...p,
                                  next_follow_up_on: e.target.value,
                                }))
                              }
                              disabled={savingEdit}
                              slotProps={{ inputLabel: { shrink: true } }}
                            />
                          </Grid>
                        </Grid>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                          <Button
                            size="small"
                            color="inherit"
                            onClick={() => setEditingId(null)}
                            disabled={savingEdit}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="small"
                            variant="contained"
                            onClick={() => handleSaveEdit(esc.id)}
                            disabled={savingEdit}
                          >
                            {savingEdit ? 'Saving...' : 'Save Changes'}
                          </Button>
                        </Box>
                      </Box>
                    ) : (
                      <>
                        <Box
                          sx={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                            mb: 1,
                          }}
                        >
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                            <Chip label={esc.channel} size="small" color="primary" variant="outlined" />
                            <Typography
                              variant="caption"
                              sx={{ fontWeight: 700, color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatJHBDateTime(esc.escalated_at)} SAST
                            </Typography>
                            {esc.created_by_name && (
                              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                · Logged by {esc.created_by_name}
                              </Typography>
                            )}
                          </Box>

                          {isAdmin && (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <IconButton
                                size="small"
                                aria-label="Edit escalation"
                                onClick={() => handleStartEdit(esc)}
                              >
                                <EditOutlined fontSize="small" />
                              </IconButton>
                              {isConfirmDelete ? (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                  <Button
                                    size="small"
                                    color="error"
                                    variant="contained"
                                    disabled={deletingId === esc.id}
                                    onClick={() => handleDeleteEscalation(esc.id)}
                                    sx={{ minHeight: 30, px: 1 }}
                                  >
                                    {deletingId === esc.id ? '...' : 'Confirm'}
                                  </Button>
                                  <Button
                                    size="small"
                                    color="inherit"
                                    onClick={() => setConfirmDeleteId(null)}
                                    sx={{ minHeight: 30, px: 1 }}
                                  >
                                    Cancel
                                  </Button>
                                </Box>
                              ) : (
                                <IconButton
                                  size="small"
                                  color="error"
                                  aria-label="Delete escalation"
                                  onClick={() => setConfirmDeleteId(esc.id)}
                                >
                                  <DeleteOutlineRounded fontSize="small" />
                                </IconButton>
                              )}
                            </Box>
                          )}
                        </Box>

                        {(esc.escalated_to || esc.contact_person) && (
                          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.75 }}>
                            {esc.escalated_to ? `To: ${esc.escalated_to}` : ''}
                            {esc.escalated_to && esc.contact_person ? ' · ' : ''}
                            {esc.contact_person ? `Contact: ${esc.contact_person}` : ''}
                          </Typography>
                        )}

                        <Typography variant="body2" sx={{ color: 'text.primary', whiteSpace: 'pre-line' }}>
                          {esc.summary}
                        </Typography>

                        {esc.outcome && (
                          <>
                            <Divider sx={{ my: 1 }} />
                            <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
                              <strong>Outcome:</strong> {esc.outcome}
                            </Typography>
                          </>
                        )}

                        {(esc.new_reference_no || esc.next_follow_up_on) && (
                          <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                            {esc.new_reference_no && (
                              <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 600 }}>
                                New Ref: {esc.new_reference_no}
                              </Typography>
                            )}
                            {esc.next_follow_up_on && (
                              <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 600 }}>
                                Next Follow-up: {formatJHBDateOnly(esc.next_follow_up_on)}
                              </Typography>
                            )}
                          </Box>
                        )}
                      </>
                    )}
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" sx={{ minHeight: 44 }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
