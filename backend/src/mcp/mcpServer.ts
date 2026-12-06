import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { TaskStatus, BugReportStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import type { SessionPayload } from '../lib/jwt';
import * as teamService from '../services/team.service';
import * as taskService from '../services/task.service';
import * as groupService from '../services/group.service';
import * as bugService from '../services/bugReport.service';
import * as notificationService from '../services/notification.service';

function ok(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function fail(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    content: [{ type: 'text' as const, text: `Error: ${message}` }],
    isError: true,
  };
}

export function createOneWayMcpServer(user: SessionPayload): McpServer {
  const isLead = user.role === 'LEAD';

  const server = new McpServer({
    name: 'oneway-tasks',
    version: '1.0.0',
  });

  // Helper avoids TS2589 / OOM from @modelcontextprotocol/sdk's recursive Zod v3+v4 overloads
  const addTool = <T extends Record<string, z.ZodTypeAny>>(
    name: string,
    description: string,
    shape: T,
    handler: (args: z.infer<z.ZodObject<T>>) => Promise<ReturnType<typeof ok> | ReturnType<typeof fail>>
  ) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (server as any).tool(name, description, shape, handler);
  };

  // =========================================================================
  // 1. SHARED READ TOOLS (LEAD & MEMBER)
  // =========================================================================

  addTool(
    'get_workspace_overview',
    'Get current team overview: your role/identity, team announcement, members with active workload, tags, and all task groups & subgroups with task counts and PR review status.',
    {},
    async () => {
      try {
        const [workspace, tasks] = await Promise.all([
          teamService.getTeamWorkspace(user.teamId),
          taskService.listTeamTasks(user.teamId),
        ]);

        const groupStats = new Map<string, { total: number; done: number; inProgress: number }>();
        const subgroupStats = new Map<string, { total: number; done: number; inProgress: number }>();

        for (const t of tasks) {
          if (t.groupId) {
            const st = groupStats.get(t.groupId) ?? { total: 0, done: 0, inProgress: 0 };
            st.total++;
            if (t.status === 'DONE') st.done++;
            if (t.status === 'IN_PROGRESS') st.inProgress++;
            groupStats.set(t.groupId, st);
          }
          if (t.subgroupId) {
            const st = subgroupStats.get(t.subgroupId) ?? { total: 0, done: 0, inProgress: 0 };
            st.total++;
            if (t.status === 'DONE') st.done++;
            if (t.status === 'IN_PROGRESS') st.inProgress++;
            subgroupStats.set(t.subgroupId, st);
          }
        }

        return ok({
          currentUser: {
            role: user.role,
            memberId: user.memberId ?? null,
            memberName: user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? null),
          },
          team: {
            id: workspace.id,
            name: workspace.name,
            announcement: workspace.announcement,
            leadInProgressCount: workspace.leadInProgressCount,
            members: workspace.members,
            tags: workspace.tags,
            groups: workspace.groups.map((g) => ({
              id: g.id,
              name: g.name,
              shortDescription: g.shortDescription,
              assignee: g.assignee,
              requirePr: g.requirePr,
              status: g.status,
              computedStatus: g.computedStatus,
              prUrl: g.prUrl,
              reviewer: g.reviewer,
              stats: groupStats.get(g.id) ?? { total: 0, done: 0, inProgress: 0 },
              subgroups: g.subgroups.map((sg) => ({
                id: sg.id,
                name: sg.name,
                shortDescription: sg.shortDescription,
                assignee: sg.assignee ?? g.assignee,
                requirePr: sg.requirePr,
                status: sg.status,
                prUrl: sg.prUrl,
                reviewer: sg.reviewer,
                stats: subgroupStats.get(sg.id) ?? { total: 0, done: 0, inProgress: 0 },
              })),
            })),
          },
        });
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'list_tasks',
    'List tasks in the team with optional filters: scope (all | mine | common), status, groupId, subgroupId, tagId, assigneeId.',
    {
      scope: z.enum(['all', 'mine', 'common']).optional().default('all'),
      status: z.enum(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']).optional(),
      groupId: z.string().optional(),
      subgroupId: z.string().optional(),
      tagId: z.string().optional(),
      assigneeId: z.string().optional(),
      includeDone: z.boolean().optional().default(true),
    },
    async (args) => {
      try {
        let tasks = await taskService.listTeamTasks(user.teamId, args.assigneeId);

        if (args.scope === 'mine') {
          if (isLead) {
            tasks = tasks.filter((t) => t.assignedToLead);
          } else {
            tasks = tasks.filter((t) => t.assigneeId === user.memberId);
          }
        } else if (args.scope === 'common') {
          tasks = tasks.filter((t) => !t.assigneeId && !t.assignedToLead);
        }

        if (args.status) {
          tasks = tasks.filter((t) => t.status === args.status);
        } else if (!args.includeDone) {
          tasks = tasks.filter((t) => t.status !== 'DONE');
        }

        if (args.groupId) tasks = tasks.filter((t) => t.groupId === args.groupId);
        if (args.subgroupId) tasks = tasks.filter((t) => t.subgroupId === args.subgroupId);
        if (args.tagId) tasks = tasks.filter((t) => t.tags.some((tg) => tg.id === args.tagId));

        return ok({ count: tasks.length, tasks });
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'get_task_details',
    'Get full Markdown specification (fullDescription), checklist, tags, status, assignee, PR URL, and review metadata for a specific task. If password-protected, optionally pass password to unlock.',
    {
      taskId: z.string().min(1),
      password: z.string().optional(),
    },
    async ({ taskId, password }) => {
      try {
        if (password) {
          const unlocked = await taskService.unlockTask(taskId, user, password);
          return ok(unlocked.task);
        }
        const task = await taskService.getTaskById(taskId, user);
        return ok(task);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'get_container_spec',
    'Get full Markdown specification, PR review status, and all inner tasks (and subgroups if kind=group) for a TaskGroup or TaskSubgroup.',
    {
      kind: z.enum(['group', 'subgroup']),
      id: z.string().min(1),
    },
    async ({ kind, id }) => {
      try {
        const [groups, tasks] = await Promise.all([
          groupService.listTeamGroups(user.teamId),
          taskService.listTeamTasks(user.teamId),
        ]);

        if (kind === 'group') {
          const group = groups.find((g) => g.id === id);
          if (!group) return fail(new Error('Группа не найдена'));
          const innerTasks = tasks.filter((t) => t.groupId === id);
          return ok({
            kind: 'group',
            ...group,
            doneTasks: innerTasks.filter((t) => t.status === 'DONE').length,
            totalTasks: innerTasks.length,
            tasks: innerTasks,
          });
        }

        for (const g of groups) {
          const sg = g.subgroups.find((s) => s.id === id);
          if (sg) {
            const innerTasks = tasks.filter((t) => t.subgroupId === id);
            return ok({
              kind: 'subgroup',
              groupName: g.name,
              ...sg,
              doneTasks: innerTasks.filter((t) => t.status === 'DONE').length,
              totalTasks: innerTasks.length,
              tasks: innerTasks,
            });
          }
        }
        return fail(new Error('Подгруппа не найдена'));
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'list_bug_reports',
    'List bug reports in the team with optional status filter (OPEN | IN_PROGRESS | RESOLVED).',
    {
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']).optional(),
    },
    async ({ status }) => {
      try {
        let bugs = await bugService.listBugReports(user.teamId);
        if (status) bugs = bugs.filter((b) => b.status === status);
        return ok({ count: bugs.length, bugs });
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'list_notifications',
    'List notifications for the current user (assignments, PR review requests, review approvals/comments, help requests).',
    {
      unreadOnly: z.boolean().optional().default(false),
    },
    async ({ unreadOnly }) => {
      try {
        let notifications = await notificationService.listNotifications(user.teamId, user);
        if (unreadOnly) notifications = notifications.filter((n) => !n.isRead);
        return ok({ count: notifications.length, notifications });
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'get_team_progress_report',
    'Get a compact team progress report: task status breakdown per member, groups/subgroups ready for PR submission, pending reviews, and upcoming/overdue deadlines.',
    {},
    async () => {
      try {
        const [workspace, tasks] = await Promise.all([
          teamService.getTeamWorkspace(user.teamId),
          taskService.listTeamTasks(user.teamId),
        ]);

        const byMember = workspace.members.map((m) => {
          const mt = tasks.filter((t) => t.assigneeId === m.id);
          return {
            memberId: m.id,
            name: m.name,
            assigned: mt.filter((t) => t.status === 'ASSIGNED').length,
            inProgress: mt.filter((t) => t.status === 'IN_PROGRESS').length,
            inReview: mt.filter((t) => t.status === 'IN_REVIEW').length,
            done: mt.filter((t) => t.status === 'DONE').length,
            total: mt.length,
          };
        });

        const readyForPr: Array<{ kind: 'group' | 'subgroup'; id: string; name: string; done: number; total: number }> = [];
        for (const g of workspace.groups) {
          const gt = tasks.filter((t) => t.groupId === g.id);
          const gDone = gt.filter((t) => t.status === 'DONE').length;
          if (g.requirePr && g.status === 'OPEN' && gt.length > 0 && gDone === gt.length) {
            readyForPr.push({ kind: 'group', id: g.id, name: g.name, done: gDone, total: gt.length });
          }
          for (const sg of g.subgroups) {
            const sgt = tasks.filter((t) => t.subgroupId === sg.id);
            const sgDone = sgt.filter((t) => t.status === 'DONE').length;
            if (sg.requirePr && sg.status === 'OPEN' && sgt.length > 0 && sgDone === sgt.length) {
              readyForPr.push({ kind: 'subgroup', id: sg.id, name: sg.name, done: sgDone, total: sgt.length });
            }
          }
        }

        const now = Date.now();
        const upcomingDeadlines = tasks
          .filter((t) => t.deadline && t.status !== 'DONE')
          .map((t) => ({
            id: t.id,
            title: t.title,
            assignee: t.assignee?.name ?? 'Общая',
            status: t.status,
            deadline: t.deadline!,
            overdue: new Date(t.deadline!).getTime() < now,
          }))
          .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
          .slice(0, 15);

        return ok({
          teamName: workspace.name,
          totals: {
            totalTasks: tasks.length,
            open: tasks.filter((t) => t.status === 'OPEN').length,
            assigned: tasks.filter((t) => t.status === 'ASSIGNED').length,
            inProgress: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
            inReview: tasks.filter((t) => t.status === 'IN_REVIEW').length,
            done: tasks.filter((t) => t.status === 'DONE').length,
          },
          byMember,
          readyForPr,
          upcomingDeadlines,
        });
      } catch (err) {
        return fail(err);
      }
    }
  );

  // =========================================================================
  // 2. WORKFLOW TOOLS (LEAD & MEMBER — backend enforces permissions)
  // =========================================================================

  addTool(
    'take_task',
    'Claim a common (unassigned) task for yourself. Once claimed, a task cannot be returned to the common pool.',
    { taskId: z.string().min(1) },
    async ({ taskId }) => {
      try {
        const task = await taskService.takeTask(taskId, user);
        return ok(task);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'start_task',
    'Move your assigned task to IN_PROGRESS status.',
    { taskId: z.string().min(1) },
    async ({ taskId }) => {
      try {
        const task = await taskService.updateTaskStatus(taskId, user, {
          status: TaskStatus.IN_PROGRESS,
        });
        return ok(task);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'complete_task',
    'Mark your task as DONE (or submit it to IN_REVIEW if requirePr=true, in which case prUrl is required).',
    {
      taskId: z.string().min(1),
      prUrl: z.string().url().optional(),
    },
    async ({ taskId, prUrl }) => {
      try {
        const task = await taskService.updateTaskStatus(taskId, user, {
          status: TaskStatus.DONE,
          prUrl,
        });
        return ok(task);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'submit_container_pr',
    'Attach a Pull Request URL to a TaskGroup or TaskSubgroup and send it for PR review. Notifies the Team Lead.',
    {
      kind: z.enum(['group', 'subgroup']),
      id: z.string().min(1),
      prUrl: z.string().url(),
    },
    async ({ kind, id, prUrl }) => {
      try {
        const result = await groupService.submitContainerPr(kind, user.teamId, id, user, prUrl);
        return ok(result);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'create_task',
    isLead
      ? 'Create a new task in the team. As Team Lead you can assign it to a memberId, "__LEAD__", or null (common task), place it in groupId/subgroupId, set tags, deadline, and requirePr.'
      : 'Create a new personal task (strictly assigned to yourself). Optionally place it in a groupId/subgroupId or attach tags.',
    {
      title: z.string().min(2).max(140),
      shortDescription: z.string().min(1).max(300),
      fullDescription: z.string().max(25000).optional().default(''),
      tagIds: z.array(z.string()).max(3).optional().default([]),
      assigneeId: z.string().nullable().optional(),
      groupId: z.string().nullable().optional(),
      subgroupId: z.string().nullable().optional(),
      deadline: z.string().nullable().optional(),
      requirePr: z.boolean().optional().default(false),
    },
    async (args) => {
      try {
        const effectiveAssigneeId = isLead ? (args.assigneeId ?? null) : (user.memberId ?? null);
        if (!isLead && !effectiveAssigneeId) {
          return fail(new Error('Не удалось определить текущего участника'));
        }
        const task = await taskService.createTask(user.teamId, user, {
          title: args.title,
          shortDescription: args.shortDescription,
          fullDescription: args.fullDescription,
          tagIds: args.tagIds,
          assigneeId: effectiveAssigneeId,
          groupId: args.groupId ?? null,
          subgroupId: args.subgroupId ?? null,
          deadline: args.deadline ?? null,
          requirePr: args.requirePr,
          isPasswordProtected: false,
        });
        return ok(task);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'ask_help',
    'Send a help / blocker message to the Team Lead regarding a specific task.',
    {
      taskId: z.string().min(1),
      message: z.string().min(3).max(1000),
    },
    async ({ taskId, message }) => {
      try {
        const notif = await notificationService.sendHelpRequest(taskId, user, message);
        return ok(notif);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'report_bug',
    'Create a new bug report in the team and notify the Team Lead.',
    {
      title: z.string().min(2).max(160),
      description: z.string().min(1).max(5000),
      stepsToReproduce: z.string().max(5000).optional().default(''),
      tagId: z.string().nullable().optional(),
    },
    async (args) => {
      try {
        const bug = await bugService.createBugReport(user.teamId, user, {
          title: args.title,
          description: args.description,
          stepsToReproduce: args.stepsToReproduce,
          tagId: args.tagId ?? null,
        });
        return ok(bug);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'list_pending_reviews',
    isLead
      ? 'List all tasks, groups, and subgroups currently in IN_REVIEW awaiting PR approval.'
      : 'List tasks, groups, and subgroups currently in IN_REVIEW where you are assigned as reviewer.',
    {},
    async () => {
      try {
        const [tasks, groups] = await Promise.all([
          taskService.listTeamTasks(user.teamId),
          groupService.listTeamGroups(user.teamId),
        ]);

        const reviewTasks = tasks.filter(
          (t) => t.status === 'IN_REVIEW' && (isLead || t.reviewerId === user.memberId)
        );

        const reviewContainers: Array<Record<string, unknown>> = [];
        for (const g of groups) {
          if (g.status === 'IN_REVIEW' && (isLead || g.reviewerId === user.memberId)) {
            reviewContainers.push({
              kind: 'group',
              id: g.id,
              name: g.name,
              prUrl: g.prUrl,
              assignee: g.assignee,
              reviewer: g.reviewer,
            });
          }
          for (const sg of g.subgroups) {
            if (sg.status === 'IN_REVIEW' && (isLead || sg.reviewerId === user.memberId)) {
              reviewContainers.push({
                kind: 'subgroup',
                id: sg.id,
                groupId: g.id,
                groupName: g.name,
                name: sg.name,
                prUrl: sg.prUrl,
                assignee: sg.assignee ?? g.assignee,
                reviewer: sg.reviewer,
              });
            }
          }
        }

        return ok({
          totalCount: reviewTasks.length + reviewContainers.length,
          containers: reviewContainers,
          tasks: reviewTasks,
        });
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'approve_review',
    'Approve a Pull Request in IN_REVIEW and mark the task, group, or subgroup as DONE. Self-approval is forbidden.',
    {
      kind: z.enum(['task', 'group', 'subgroup']),
      id: z.string().min(1),
    },
    async ({ kind, id }) => {
      try {
        if (kind === 'task') {
          const task = await taskService.approveReview(id, user);
          return ok(task);
        }
        const res = await groupService.approveContainerReview(kind, user.teamId, id, user);
        return ok(res);
      } catch (err) {
        return fail(err);
      }
    }
  );

  addTool(
    'request_changes',
    'Request changes on a Pull Request in IN_REVIEW, returning it back to active work and notifying the author.',
    {
      kind: z.enum(['task', 'group', 'subgroup']),
      id: z.string().min(1),
      comment: z.string().max(1000).optional(),
    },
    async ({ kind, id, comment }) => {
      try {
        if (kind === 'task') {
          const task = await taskService.requestReviewChanges(id, user, comment ?? '');
          return ok(task);
        }
        const res = await groupService.requestContainerChanges(kind, user.teamId, id, user, comment);
        return ok(res);
      } catch (err) {
        return fail(err);
      }
    }
  );

  // =========================================================================
  // 3. TEAM LEAD-ONLY MANAGEMENT TOOLS
  // =========================================================================

  if (isLead) {
    addTool(
      'update_task',
      '[Team Lead only] Edit an existing task (title, descriptions, assigneeId, groupId, subgroupId, deadline, requirePr, tagIds).',
      {
        taskId: z.string().min(1),
        title: z.string().min(2).max(140).optional(),
        shortDescription: z.string().min(1).max(300).optional(),
        fullDescription: z.string().max(25000).optional(),
        assigneeId: z.string().nullable().optional(),
        groupId: z.string().nullable().optional(),
        subgroupId: z.string().nullable().optional(),
        deadline: z.string().nullable().optional(),
        requirePr: z.boolean().optional(),
        tagIds: z.array(z.string()).max(3).optional(),
      },
      async ({ taskId, ...rest }) => {
        try {
          const task = await taskService.updateTask(taskId, user, rest);
          return ok(task);
        } catch (err) {
          return fail(err);
        }
      }
    );

    addTool(
      'delete_task',
      '[Team Lead only] Permanently delete a task.',
      { taskId: z.string().min(1) },
      async ({ taskId }) => {
        try {
          const res = await taskService.deleteTask(taskId, user);
          return ok(res);
        } catch (err) {
          return fail(err);
        }
      }
    );

    addTool(
      'assign_reviewer',
      '[Team Lead only] Assign or clear a reviewer (memberId or null) for a task, group, or subgroup currently in IN_REVIEW.',
      {
        kind: z.enum(['task', 'group', 'subgroup']),
        id: z.string().min(1),
        reviewerId: z.string().nullable(),
      },
      async ({ kind, id, reviewerId }) => {
        try {
          if (kind === 'task') {
            const task = await taskService.assignReviewer(id, user, reviewerId);
            return ok(task);
          }
          const res = await groupService.assignContainerReviewer(kind, user.teamId, id, reviewerId);
          return ok(res);
        } catch (err) {
          return fail(err);
        }
      }
    );

    addTool(
      'create_group',
      '[Team Lead only] Create a new task group.',
      {
        name: z.string().min(1).max(120),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default('#2563EB'),
        assigneeId: z.string().nullable().optional(),
      },
      async (args) => {
        try {
          const group = await groupService.createGroup(user.teamId, args);
          return ok(group);
        } catch (err) {
          return fail(err);
        }
      }
    );

    addTool(
      'create_subgroup',
      '[Team Lead only] Create a new subgroup inside an existing task group.',
      {
        groupId: z.string().min(1),
        name: z.string().min(1).max(120),
        assigneeId: z.string().nullable().optional(),
      },
      async ({ groupId, name, assigneeId }) => {
        try {
          const subgroup = await groupService.createSubgroup(user.teamId, groupId, {
            name,
            assigneeId,
          });
          return ok(subgroup);
        } catch (err) {
          return fail(err);
        }
      }
    );

    addTool(
      'update_announcement',
      '[Team Lead only] Set or clear (pass null or empty string) the silent team announcement banner.',
      { announcement: z.string().max(1000).nullable() },
      async ({ announcement }) => {
        try {
          const res = await teamService.updateAnnouncement(user.teamId, announcement);
          return ok(res);
        } catch (err) {
          return fail(err);
        }
      }
    );

    addTool(
      'update_bug_status',
      '[Team Lead only] Change the status of a bug report (OPEN | IN_PROGRESS | RESOLVED).',
      {
        bugId: z.string().min(1),
        status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
      },
      async ({ bugId, status }) => {
        try {
          const bug = await bugService.updateBugReportStatus(
            bugId,
            user,
            status as BugReportStatus
          );
          return ok(bug);
        } catch (err) {
          return fail(err);
        }
      }
    );
  }

  // Silence unused prisma import if needed
  void prisma;

  return server;
}
