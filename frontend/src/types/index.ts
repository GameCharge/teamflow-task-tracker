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
