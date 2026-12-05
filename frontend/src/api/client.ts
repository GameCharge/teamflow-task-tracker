import type {
  AppNotification,
  AuthUser,
  BugReport,
  BugReportStatus,
  McpTokenRecord,
  Tag,
  Task,
  TaskGroup,
  TaskStatus,
  TaskSubgroup,
  TeamSummary,
  WorkspaceData,
  WorkspaceMember,
} from '../types';

const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getAuthToken(): string | null {
  return localStorage.getItem('onewaytasks_token');
}

export function getTaskUnlockToken(taskId: string): string | null {
  return sessionStorage.getItem(`onewaytasks_unlock_${taskId}`);
}

export function setTaskUnlockToken(taskId: string, token: string): void {
  sessionStorage.setItem(`onewaytasks_unlock_${taskId}`, token);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  extraHeaders: Record<string, string> = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(data.error || 'Не удалось выполнить запрос', res.status, data.code);
  }

  return data as T;
}

export const api = {
  // Teams
  listTeams: () => request<{ teams: TeamSummary[] }>('/teams'),

  createTeam: (payload: {
    masterPassword: string;
    name: string;
    leadPassword: string;
    memberPassword?: string;
    members: Array<{ name: string; password: string }>;
  }) =>
    request<{ team: TeamSummary }>('/teams', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  authTeam: (
    teamId: string,
    payload:
      | { role: 'LEAD'; password: string }
      | { role: 'MEMBER'; memberId: string; password: string }
  ) =>
    request<{ token: string; user: AuthUser }>(`/teams/${teamId}/auth`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getWorkspace: (teamId: string) =>
    request<{ workspace: WorkspaceData }>(`/teams/${teamId}/workspace`),

  updateAnnouncement: (teamId: string, announcement: string | null) =>
    request<{ announcement: string | null; announcementUpdatedAt: string | null }>(
      `/teams/${teamId}/announcement`,
      {
        method: 'PATCH',
        body: JSON.stringify({ announcement }),
      }
    ),

  // Members
  addMember: (teamId: string, name: string, password: string) =>
    request<{ member: WorkspaceMember }>(`/teams/${teamId}/members`, {
      method: 'POST',
      body: JSON.stringify({ name, password }),
    }),

  updateMemberPassword: (teamId: string, memberId: string, password: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/members/${memberId}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    }),

  removeMember: (teamId: string, memberId: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/members/${memberId}`, {
      method: 'DELETE',
    }),

  // Tags
  createTag: (teamId: string, payload: { name: string; color: string }) =>
    request<{ tag: Tag }>(`/teams/${teamId}/tags`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTag: (teamId: string, tagId: string, payload: { name: string; color: string }) =>
    request<{ tag: Tag }>(`/teams/${teamId}/tags/${tagId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTag: (teamId: string, tagId: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/tags/${tagId}`, {
      method: 'DELETE',
    }),

  // Groups & Subgroups
  createGroup: (
    teamId: string,
    payload: { name: string; color: string; assigneeId: string | null }
  ) =>
    request<{ group: TaskGroup }>(`/teams/${teamId}/groups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateGroup: (
    teamId: string,
    groupId: string,
    payload: { name?: string; color?: string; assigneeId?: string | null }
  ) =>
    request<{ group: TaskGroup }>(`/teams/${teamId}/groups/${groupId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteGroup: (teamId: string, groupId: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/groups/${groupId}`, {
      method: 'DELETE',
    }),

  createSubgroup: (
    teamId: string,
    groupId: string,
    payload: { name: string; assigneeId: string | null }
  ) =>
    request<{ subgroup: TaskSubgroup }>(`/teams/${teamId}/groups/${groupId}/subgroups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSubgroup: (
    teamId: string,
    subgroupId: string,
    payload: { name?: string; assigneeId?: string | null }
  ) =>
    request<{ subgroup: TaskSubgroup }>(`/teams/${teamId}/subgroups/${subgroupId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteSubgroup: (teamId: string, subgroupId: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/subgroups/${subgroupId}`, {
      method: 'DELETE',
    }),

  submitContainerPr: (teamId: string, kind: 'group' | 'subgroup', id: string, prUrl: string) =>
    request<{ id: string; status: TaskStatus; prUrl: string | null }>(
      `/teams/${teamId}/${kind === 'group' ? 'groups' : 'subgroups'}/${id}/submit-pr`,
      {
        method: 'POST',
        body: JSON.stringify({ prUrl }),
      }
    ),

  assignContainerReviewer: (
    teamId: string,
    kind: 'group' | 'subgroup',
    id: string,
    reviewerId: string | null
  ) =>
    request<{ success: boolean }>(
      `/teams/${teamId}/${kind === 'group' ? 'groups' : 'subgroups'}/${id}/reviewer`,
      {
        method: 'PATCH',
        body: JSON.stringify({ reviewerId }),
      }
    ),

  approveContainerReview: (teamId: string, kind: 'group' | 'subgroup', id: string) =>
    request<{ success: boolean }>(
      `/teams/${teamId}/${kind === 'group' ? 'groups' : 'subgroups'}/${id}/approve-review`,
      {
        method: 'POST',
      }
    ),

  requestContainerChanges: (
    teamId: string,
    kind: 'group' | 'subgroup',
    id: string,
    comment?: string
  ) =>
    request<{ success: boolean }>(
      `/teams/${teamId}/${kind === 'group' ? 'groups' : 'subgroups'}/${id}/request-changes`,
      {
        method: 'POST',
        body: JSON.stringify({ comment: comment ?? '' }),
      }
    ),

  bulkImport: (
    teamId: string,
    payload: {
      groups: Array<{
        name: string;
        color: string;
        shortDescription: string;
        fullDescription: string;
        assigneeId: string | null;
        requirePr: boolean;
        subgroups: Array<{
          name: string;
          shortDescription: string;
          fullDescription: string;
          assigneeId: string | null;
          requirePr: boolean;
          tasks: Array<{
            title: string;
            shortDescription: string;
            fullDescription: string;
            assigneeId: string | null;
            requirePr: boolean;
            tagIds: string[];
          }>;
        }>;
        tasks: Array<{
          title: string;
          shortDescription: string;
          fullDescription: string;
          assigneeId: string | null;
          requirePr: boolean;
          tagIds: string[];
        }>;
      }>;
      tasks: Array<{
        title: string;
        shortDescription: string;
        fullDescription: string;
        assigneeId: string | null;
        requirePr: boolean;
        tagIds: string[];
      }>;
    }
  ) =>
    request<{ createdGroups: number; createdSubgroups: number; createdTasks: number }>(
      `/teams/${teamId}/import`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  // Tasks
  listTasks: (teamId: string, memberId?: string) => {
    const query = memberId ? `?memberId=${encodeURIComponent(memberId)}` : '';
    return request<{ tasks: Task[] }>(`/teams/${teamId}/tasks${query}`);
  },

  getTask: (taskId: string) => {
    const unlockToken = getTaskUnlockToken(taskId);
    const headers: Record<string, string> = {};
    if (unlockToken) {
      headers['X-Task-Unlock-Token'] = unlockToken;
    }
    return request<{ task: Task }>(`/tasks/${taskId}`, {}, headers);
  },

  createTask: (
    teamId: string,
    payload: {
      title: string;
      shortDescription: string;
      fullDescription: string;
      tagIds: string[];
      assigneeId: string | null;
      groupId?: string | null;
      subgroupId?: string | null;
      deadline: string | null;
      requirePr: boolean;
      isPasswordProtected: boolean;
      password?: string;
    }
  ) =>
    request<{ task: Task }>(`/teams/${teamId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (
    taskId: string,
    payload: {
      title?: string;
      shortDescription?: string;
      fullDescription?: string;
      tagIds?: string[];
      assigneeId?: string | null;
      groupId?: string | null;
      subgroupId?: string | null;
      deadline?: string | null;
      requirePr?: boolean;
      isPasswordProtected?: boolean;
      password?: string;
    }
  ) =>
    request<{ task: Task }>(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTask: (taskId: string) =>
    request<{ success: boolean }>(`/tasks/${taskId}`, {
      method: 'DELETE',
    }),

  unlockTask: (taskId: string, password: string) =>
    request<{ task: Task; unlockToken: string }>(`/tasks/${taskId}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  takeTask: (taskId: string) =>
    request<{ task: Task }>(`/tasks/${taskId}/take`, {
      method: 'POST',
    }),

  updateTaskStatus: (taskId: string, status: TaskStatus, prUrl?: string) =>
    request<{ task: Task }>(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, prUrl }),
    }),

  // Notifications & Help requests
  listNotifications: (teamId: string) =>
    request<{ notifications: AppNotification[] }>(`/teams/${teamId}/notifications`),

  markNotificationsRead: (teamId: string, notificationId?: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/notifications/read`, {
      method: 'PATCH',
      body: JSON.stringify({ notificationId }),
    }),

  getVapidPublicKey: (teamId: string) =>
    request<{ publicKey: string }>(`/teams/${teamId}/push/vapid-key`),

  subscribePush: (teamId: string, subscription: PushSubscriptionJSON) =>
    request<{ success: boolean }>(`/teams/${teamId}/push/subscribe`, {
      method: 'POST',
      body: JSON.stringify(subscription),
    }),

  sendHelpRequest: (taskId: string, message: string) =>
    request<{ notification: AppNotification }>(`/tasks/${taskId}/help`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  // Review workflow
  assignReviewer: (taskId: string, reviewerId: string | null) =>
    request<{ task: Task }>(`/tasks/${taskId}/reviewer`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewerId }),
    }),

  approveReview: (taskId: string) =>
    request<{ task: Task }>(`/tasks/${taskId}/approve-review`, {
      method: 'POST',
    }),

  requestReviewChanges: (taskId: string, comment?: string) =>
    request<{ task: Task }>(`/tasks/${taskId}/request-changes`, {
      method: 'POST',
      body: JSON.stringify({ comment: comment ?? '' }),
    }),

  // Bug Reports
  uploadBugImages: async (teamId: string, files: File[]): Promise<{ urls: string[] }> => {
    const token = getAuthToken();
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/teams/${teamId}/bugs/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(data.error || 'Не удалось загрузить изображения', res.status, data.code);
    }
    return data as { urls: string[] };
  },

  listBugReports: (teamId: string) =>
    request<{ bugs: BugReport[] }>(`/teams/${teamId}/bugs`),

  createBugReport: (
    teamId: string,
    payload: {
      title: string;
      description: string;
      stepsToReproduce: string;
      tagId: string | null;
      attachments?: string[];
    }
  ) =>
    request<{ bug: BugReport }>(`/teams/${teamId}/bugs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateBugReportStatus: (bugId: string, status: BugReportStatus) =>
    request<{ bug: BugReport }>(`/bugs/${bugId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteBugReport: (bugId: string) =>
    request<{ success: boolean }>(`/bugs/${bugId}`, {
      method: 'DELETE',
    }),

  // MCP API Tokens
  listMcpTokens: (teamId: string) =>
    request<{ tokens: McpTokenRecord[] }>(`/teams/${teamId}/mcp-tokens`),

  createMcpToken: (teamId: string, name?: string) =>
    request<{ token: string; record: McpTokenRecord }>(`/teams/${teamId}/mcp-tokens`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  revokeMcpToken: (teamId: string, tokenId: string) =>
    request<{ success: boolean }>(`/teams/${teamId}/mcp-tokens/${tokenId}`, {
      method: 'DELETE',
    }),
};
