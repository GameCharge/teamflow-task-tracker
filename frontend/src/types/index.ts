export type UserRole = 'LEAD' | 'MEMBER';

export type TaskStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'DONE';

export interface MemberSummary {
  id: string;
  name: string;
}

export interface WorkspaceMember extends MemberSummary {
  inProgressCount: number;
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

export interface Task {
  id: string;
  teamId: string;
  title: string;
  shortDescription: string;
  fullDescription: string | null;
  isLocked: boolean;
  status: TaskStatus;
  assigneeId: string | null;
  assignee: MemberSummary | null;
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
  members: WorkspaceMember[];
  tags: Tag[];
}

export type NotificationType = 'TASK_ASSIGNED' | 'HELP_REQUEST' | 'BUG_REPORT';

export type BugReportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface BugReport {
  id: string;
  teamId: string;
  title: string;
  description: string;
  stepsToReproduce: string;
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
