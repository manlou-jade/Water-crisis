export type MemberRole = 'admin' | 'member' | 'wcc_member';

export interface CommitteeMember {
  user_id: string;
  email: string;
  full_name: string | null;
  role: MemberRole;
  job_title: string | null;
  active: boolean;
  created_at: string;
}

export interface ReportedIssueRow {
  id?: string | number;
  report_date: string | null;
  report_time: string | null;
  resident_initials?: string | null;
  full_name?: string | null;
  address: string | null;
  masked_contact?: string | null;
  contact_no?: string | null;
  ref_no: string | null;
  masked_meter?: string | null;
  meter_no?: string | null;
  category: string | null;
  details: string | null;
  status: string | null;
  site_visit_datetime: string | null;
  resolved_at: string | null;
  committee_notes: string | null;
  assigned_to?: string | null;
  escalated_to_jw?: boolean | null;
}

export const ESCALATION_CHANNELS = [
  'Phone',
  'Email',
  'WhatsApp',
  'Portal',
  'In person',
  'Councillor',
  'Other',
] as const;

export type EscalationChannel = (typeof ESCALATION_CHANNELS)[number];

export interface IssueEscalation {
  id: string;
  issue_id: string;
  escalated_at: string;
  channel: EscalationChannel;
  escalated_to: string | null;
  contact_person: string | null;
  summary: string;
  outcome: string | null;
  new_reference_no: string | null;
  next_follow_up_on: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface MeetingRecord {
  id: string;
  meeting_date: string;
  title: string;
  minutes_url: string | null;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
}

export const TASK_STATUSES = ['To do', 'In progress', 'Blocked', 'Done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['Low', 'Normal', 'High'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface CommitteeTask {
  id: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  due_date: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  meeting_id: string | null;
  issue_id: string | null;
  notes: string | null;
  completed_at: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExportLogRecord {
  id?: string;
  user_id?: string;
  user_name?: string | null;
  export_type: string;
  row_count: number;
  filters?: Record<string, unknown> | null;
  exported_at?: string;
}
