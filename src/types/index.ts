/** Shared TypeScript types for the DocuQuest E2E suite. */

export type WorkflowStatus =
  | 'draft'
  | 'issued'
  | 'approval'
  | 'change-request'
  | 'pending-revision'
  | 'archive'
  | 'feedback-request'
  | 'periodic-review';

export const WORKFLOW_TABS = [
  { name: 'approval', linkText: 'Approvals' },
  { name: 'change-request', linkText: 'Change requests' },
  { name: 'pending-revision', linkText: 'Pending revision' },
  { name: 'archive', linkText: 'Archive approvals' },
  { name: 'feedback-request', linkText: 'Feedback requests' },
  { name: 'periodic-review', linkText: 'Periodic review' },
] as const;

export interface TestUser {
  username: string;
  password: string;
  role: string;
}

export type LightSignalStatus = 'due' | 'overdue' | 'coming-due' | 'ok' | 'none';

export type ApprovalWorkflowType = 'parallel' | 'serial' | 'voting';

export type DispositionStage = 'active' | 'inactive' | 'archive' | 'destroy';

export interface RevisionRecord {
  version: string;
  date: string;
  author: string;
  comments?: string;
  isActive?: boolean;
}

export interface ChangeRequest {
  id?: string;
  reason: string;
  requester?: string;
  status?: 'pending' | 'accepted' | 'declined';
  declineReason?: string;
}

// ── AuditQuest ──

export type AuditStatus =
  | 'scheduled'
  | 'planning'
  | 'in-progress'
  | 'report'
  | 'follow-up'
  | 'closed'
  | 'cancelled';

export type FindingCategory =
  | 'non-conformity-major'
  | 'non-conformity-minor'
  | 'observation'
  | 'opportunity-for-improvement'
  | 'best-practice';

export type AuditType =
  | 'internal'
  | 'supplier'
  | 'customer'
  | 'third-party'
  | 'financial'
  | 'sox'
  | 'compliance'
  | 'qms'
  | 'environmental'
  | 'health-safety'
  | 'lpa';

