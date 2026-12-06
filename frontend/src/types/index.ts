export type UserRole = 'LEAD' | 'MEMBER';

export type TaskStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';

export type GroupComputedStatus = 'WAITING' | 'IN_PROGRESS' | 'DONE';

export interface MemberSummary {
  id: string;
  name: string;
}

export interface WorkspaceMember extends MemberSummary {
  inProgressCount: number;
  isOnline: boolean;
  lastSeenAt: string | null;
}

export interface TeamSummary {
  id: string;
  name: string;
  activeTasksCount: number;
  members: MemberSummary[];
  createdAt: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  isDefault?: boolean;
}

export interface TaskSubgroup {
  id: string;
  teamId: string;
  groupId: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  requirePr: boolean;
  status: TaskStatus;
  computedStatus?: GroupComputedStatus;
  prUrl: string | null;
  reviewerId: string | null;
  reviewer: MemberSummary | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  prSubmittedByRole?: string | null;
  prSubmittedByMemberId?: string | null;
  assigneeId: string | null;
  assignedToLead: boolean;
  assignee: MemberSummary | null;
  tasksCount: number;
  createdAt: string;
}

export interface TaskGroup {
  id: string;
  teamId: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  requirePr: boolean;
  status: TaskStatus;
  computedStatus?: GroupComputedStatus;
  prUrl: string | null;
  reviewerId: string | null;
  reviewer: MemberSummary | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  prSubmittedByRole?: string | null;
  prSubmittedByMemberId?: string | null;
  color: string;
  assigneeId: string | null;
  assignedToLead: boolean;
  assignee: MemberSummary | null;
  tasksCount: number;
  createdAt: string;
  subgroups: TaskSubgroup[];
}

export interface ReviewContainerItem {
  kind: 'group' | 'subgroup';
  id: string;
  groupId: string;
  groupName: string;
  groupColor: string;
  name: string;
  shortDescription: string;
  status: TaskStatus;
  prUrl: string | null;
  assigneeId: string | null;
  assignee: MemberSummary | null;
  reviewerId: string | null;
  reviewer: MemberSummary | null;
  reviewComment?: string | null;
  totalTasks: number;
  doneTasks: number;
}

export interface Task {
  id: string;
  teamId: string;
  title: string;
  shortDescription: string;
  fullDescription: string | null;
  isLocked: boolean;
  status: TaskStatus;
  assigneeId: string | null;
  assignedToLead?: boolean;
  assignee: MemberSummary | null;
  reviewerId: string | null;
  reviewer: MemberSummary | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  prSubmittedByRole?: string | null;
  prSubmittedByMemberId?: string | null;
  groupId: string | null;
  group: { id: string; name: string; color: string } | null;
  subgroupId: string | null;
  subgroup: { id: string; name: string } | null;
  deadline: string | null;
  requirePr: boolean;
  prUrl: string | null;
  isPasswordProtected: boolean;
  tags: Tag[];
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  teamId: string;
  teamName: string;
  role: UserRole;
  memberId: string | null;
  memberName: string;
}

export interface WorkspaceData {
  id: string;
  name: string;
  announcement: string | null;
  announcementUpdatedAt: string | null;
  leadOnline: boolean;
  leadLastSeenAt: string | null;
  leadInProgressCount: number;
  members: WorkspaceMember[];
  tags: Tag[];
  groups: TaskGroup[];
}

export interface PresenceUpdatePayload {
  onlineKeys: string[];
  updatedKey: string;
  lastSeenAt: string;
}

export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'HELP_REQUEST'
  | 'BUG_REPORT'
  | 'PR_SUBMITTED'
  | 'REVIEW_ASSIGNED'
  | 'PR_APPROVED'
  | 'PR_CHANGES_REQUESTED';

export type BugReportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface BugReport {
  id: string;
  teamId: string;
  title: string;
  description: string;
  stepsToReproduce: string;
  attachments: string[];
  tagId: string | null;
  tag: Tag | null;
  reporterName: string;
  reporterMemberId: string | null;
  status: BugReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  teamId: string;
  type: NotificationType;
  targetRole: UserRole;
  targetMemberId: string | null;
  senderName: string;
  taskId: string | null;
  taskTitle: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface StoredSession {
  token: string;
  user: AuthUser;
}

export interface McpTokenRecord {
  id: string;
  name: string;
  prefix: string;
  role: UserRole;
  lastUsedAt: string | null;
  createdAt: string;
}
