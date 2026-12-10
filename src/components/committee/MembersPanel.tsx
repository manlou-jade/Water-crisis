import { useState, type FormEvent } from 'react';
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
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined';
import SaveRounded from '@mui/icons-material/SaveRounded';
import { createEphemeralSupabaseClient, supabase } from '../../lib/supabase';
import type { CommitteeMember, MemberRole } from '../../types/committee';

interface MembersPanelProps {
  currentMember: CommitteeMember;
  members: CommitteeMember[];
  onMembersChanged: () => Promise<void> | void;
}

interface MemberDraft {
  full_name: string;
  job_title: string;
  role: MemberRole;
  active: boolean;
}

export function MembersPanel({
  currentMember,
  members,
  onMembersChanged,
}: MembersPanelProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<MemberRole>('member');
  const [jobTitle, setJobTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [addFeedback, setAddFeedback] = useState<{
    severity: 'success' | 'error';
    text: string;
  } | null>(null);

  const [drafts, setDrafts] = useState<Record<string, MemberDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { severity: 'success' | 'error'; text: string }>
  >({});

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    const targetEmail = email.trim();
    const targetName = fullName.trim();
    const targetJobTitle = jobTitle.trim();

    if (!targetEmail || !password || !targetName) {
      setAddFeedback({
        severity: 'error',
        text: 'Email, temporary password, and full name are required.',
      });
      return;
    }

    setAdding(true);
    setAddFeedback(null);

    try {
      const tempClient = createEphemeralSupabaseClient();
      const { error: signUpError } = await tempClient.auth.signUp({
        email: targetEmail,
        password,
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });

      let existedAlready = false;
      if (signUpError) {
        const msg = signUpError.message || '';
        if (/already registered|already exists|user already/i.test(msg)) {
          existedAlready = true;
        } else {
          throw new Error(msg || 'Unable to create auth account for member.');
        }
      }

      const { error: rpcError } = await supabase.rpc('add_member_by_email', {
        p_email: targetEmail,
        p_full_name: targetName,
        p_role: role,
        p_job_title: targetJobTitle || null,
      });

      if (rpcError) {
        throw new Error(rpcError.message || 'Could not register member profile via RPC.');
      }

      setAddFeedback({
        severity: 'success',
        text: existedAlready
          ? `Existing login ${targetEmail} linked and saved as committee ${role}.`
          : `Added ${targetName} (${targetEmail}) as committee ${role}.`,
      });
      setEmail('');
      setPassword('');
      setFullName('');
      setRole('member');
      setJobTitle('');
      await onMembersChanged();
    } catch (err) {
      setAddFeedback({
        severity: 'error',
        text: err instanceof Error ? err.message : 'Unable to add member.',
      });
    } finally {
      setAdding(false);
    }
  };

  const getDraft = (m: CommitteeMember): MemberDraft =>
    drafts[m.user_id] ?? {
      full_name: m.full_name ?? '',
      job_title: m.job_title ?? '',
      role: m.role,
      active: m.active,
    };

  const updateDraft = (
    m: CommitteeMember,
    field: keyof MemberDraft,
    value: string | boolean
  ) => {
    const isSelf = m.user_id === currentMember.user_id;
    if (isSelf && field === 'active' && value === false) return;
    if (isSelf && field === 'role' && value !== 'admin') return;

    setDrafts((prev) => {
      const base = prev[m.user_id] ?? {
        full_name: m.full_name ?? '',
        job_title: m.job_title ?? '',
        role: m.role,
        active: m.active,
      };
      return {
        ...prev,
        [m.user_id]: {
          ...base,
          [field]: value,
        },
      };
    });
    setRowFeedback((prev) => {
      if (!prev[m.user_id]) return prev;
      const next = { ...prev };
      delete next[m.user_id];
      return next;
    });
  };

  const handleSaveMember = async (m: CommitteeMember) => {
    const draft = drafts[m.user_id];
    if (!draft) return;

    const isSelf = m.user_id === currentMember.user_id;
    if (isSelf && (!draft.active || draft.role !== 'admin')) {
      setRowFeedback((prev) => ({
        ...prev,
        [m.user_id]: {
          severity: 'error',
          text: 'You cannot demote or deactivate your own admin account.',
        },
      }));
      return;
    }

    setSavingId(m.user_id);
    setRowFeedback((prev) => {
      const next = { ...prev };
      delete next[m.user_id];
      return next;
    });

    try {
      const { error } = await supabase
        .from('members')
        .update({
          full_name: draft.full_name.trim() || null,
          job_title: draft.job_title.trim() || null,
          role: draft.role,
          active: draft.active,
        })
        .eq('user_id', m.user_id);

      if (error) {
        throw new Error(error.message || 'Could not update member.');
      }

      setDrafts((prev) => {
        const next = { ...prev };
        delete next[m.user_id];
        return next;
      });
      setRowFeedback((prev) => ({
        ...prev,
        [m.user_id]: { severity: 'success', text: 'Saved' },
      }));
      await onMembersChanged();
    } catch (err) {
      setRowFeedback((prev) => ({
        ...prev,
        [m.user_id]: {
          severity: 'error',
          text: err instanceof Error ? err.message : 'Save failed',
        },
      }));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Card>
        <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <PersonAddOutlined sx={{ color: 'primary.main', fontSize: 22 }} aria-hidden="true" />
            <Typography variant="h6">Add Committee Member</Typography>
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            Create a login (or link an existing account) and register the committee member&apos;s
            role and job title.
          </Typography>

          <Box component="form" onSubmit={handleAddMember}>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Email"
                  type="email"
                  size="small"
                  fullWidth
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={adding}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
                <TextField
                  label="Temporary password"
                  type="password"
                  size="small"
                  fullWidth
                  required
                  slotProps={{ htmlInput: { minLength: 6 } }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={adding}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
                <TextField
                  label="Full name"
                  size="small"
                  fullWidth
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={adding}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3, md: 1.5 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="new-member-role">Role</InputLabel>
                  <Select
                    labelId="new-member-role"
                    label="Role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as MemberRole)}
                    disabled={adding}
                  >
                    <MenuItem value="member">Member</MenuItem>
                    <MenuItem value="admin">Admin</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 6, sm: 3, md: 2.5 }}>
                <TextField
                  label="Job title"
                  size="small"
                  fullWidth
                  placeholder="e.g. Ward 54 Coordinator"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  disabled={adding}
                />
              </Grid>
            </Grid>

            <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                disabled={adding}
                startIcon={<PersonAddOutlined />}
                sx={{ minHeight: 44 }}
              >
                {adding ? 'Adding member...' : 'Add member'}
              </Button>
            </Box>
          </Box>

          {addFeedback && (
            <Alert severity={addFeedback.severity} sx={{ mt: 2 }}>
              {addFeedback.text}
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
          <Typography variant="h6" sx={{ mb: 0.5 }}>
            Committee Members ({members.length})
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            Manage active access, roles, and job titles. Admins cannot deactivate or demote
            themselves.
          </Typography>

          <TableContainer sx={{ overflowX: 'auto', borderRadius: 2, border: '1px solid rgba(145, 158, 171, 0.2)' }}>
            <Table size="small" aria-label="Committee members table" sx={{ minWidth: 820 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: '#F4F6F8' }}>
                  <TableCell sx={{ fontWeight: 700 }}>Name</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Email</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Job Title</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Active</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {members.map((m) => {
                  const draft = getDraft(m);
                  const isDirty = Boolean(drafts[m.user_id]);
                  const isSaving = savingId === m.user_id;
                  const isSelf = m.user_id === currentMember.user_id;
                  const feedback = rowFeedback[m.user_id];

                  return (
                    <TableRow key={m.user_id} hover sx={{ '& td': { verticalAlign: 'middle', py: 1.25 } }}>
                      <TableCell sx={{ minWidth: 170 }}>
                        <TextField
                          size="small"
                          fullWidth
                          value={draft.full_name}
                          disabled={isSaving}
                          onChange={(e) => updateDraft(m, 'full_name', e.target.value)}
                          slotProps={{ htmlInput: { 'aria-label': `Name for ${m.email}` } }}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <Typography variant="body2">{m.email}</Typography>
                          {isSelf && <Chip size="small" label="You" color="primary" variant="outlined" />}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ minWidth: 120 }}>
                        <Select
                          size="small"
                          fullWidth
                          value={draft.role}
                          disabled={isSaving || isSelf}
                          onChange={(e) => updateDraft(m, 'role', e.target.value as MemberRole)}
                          inputProps={{ 'aria-label': `Role for ${m.email}` }}
                        >
                          <MenuItem value="member">member</MenuItem>
                          {draft.role === 'wcc_member' && (
                            <MenuItem value="wcc_member">wcc_member</MenuItem>
                          )}
                          <MenuItem value="admin">admin</MenuItem>
                        </Select>
                      </TableCell>
                      <TableCell sx={{ minWidth: 170 }}>
                        <TextField
                          size="small"
                          fullWidth
                          value={draft.job_title}
                          disabled={isSaving}
                          onChange={(e) => updateDraft(m, 'job_title', e.target.value)}
                          slotProps={{ htmlInput: { 'aria-label': `Job title for ${m.email}` } }}
                        />
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={draft.active}
                          disabled={isSaving || isSelf}
                          onChange={(e) => updateDraft(m, 'active', e.target.checked)}
                          slotProps={{ input: { 'aria-label': `Active status for ${m.email}` } }}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                          <Button
                            size="small"
                            variant="contained"
                            disabled={!isDirty || isSaving}
                            startIcon={<SaveRounded sx={{ fontSize: 16 }} />}
                            onClick={() => handleSaveMember(m)}
                            sx={{ minHeight: 36 }}
                          >
                            {isSaving ? 'Saving...' : 'Save'}
                          </Button>
                          {feedback && (
                            <Typography
                              variant="caption"
                              sx={{
                                color: feedback.severity === 'error' ? 'error.main' : 'secondary.main',
                                fontWeight: 600,
                              }}
                            >
                              {feedback.text}
                            </Typography>
                          )}
                        </Box>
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
