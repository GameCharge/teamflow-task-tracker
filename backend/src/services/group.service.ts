import { NotificationType, TaskStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/auth';
import { emitToTeam } from '../lib/socket';
import type { SessionPayload } from '../lib/jwt';
import { isValidHttpUrl } from '../utils/validation';
import { createAndEmitNotification } from './notification.service';

const LEAD_ASSIGNEE_ID = '__LEAD__';
const DEFAULT_CHANGES_COMMENT = 'Причина отправления на доработку находится в комментариях к PR';

async function resolveAssignee(teamId: string, assigneeId?: string | null) {
  if (!assigneeId) {
    return { assigneeId: null as string | null, assignedToLead: false };
  }
  if (assigneeId === LEAD_ASSIGNEE_ID) {
    return { assigneeId: null as string | null, assignedToLead: true };
  }
  const member = await prisma.member.findFirst({
    where: { id: assigneeId, teamId, isActive: true },
  });
  if (!member) {
    throw new AppError('Указанный участник не принадлежит этой команде', 400);
  }
  return { assigneeId: member.id, assignedToLead: false };
}

function serializeAssignee(
  assignedToLead: boolean,
  assignee: { id: string; name: string } | null
) {
  if (assignedToLead) {
    return {
      assigneeId: LEAD_ASSIGNEE_ID,
      assignedToLead: true,
      assignee: { id: LEAD_ASSIGNEE_ID, name: 'Тимлид' },
    };
  }
  return {
    assigneeId: assignee?.id ?? null,
    assignedToLead: false,
    assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
  };
}

export type GroupComputedStatus = 'WAITING' | 'IN_PROGRESS' | 'DONE';

function computeGroupStatus(
  group: {
    status: TaskStatus;
    requirePr: boolean;
    subgroups: Array<{ id: string; status: TaskStatus; requirePr: boolean }>;
    tasks: Array<{ status: TaskStatus; subgroupId: string | null }>;
  }
): GroupComputedStatus {
  const hasSubgroups = group.subgroups.length > 0;

  // 1. DONE: all subgroups inside have PR approved (or all inner tasks done if subgroup doesn't require PR),
  //    or if group has no subgroups, all its tasks are done (or group PR itself is approved).
  if (group.status === TaskStatus.DONE) {
    return 'DONE';
  }
  if (hasSubgroups) {
    const allSubgroupsDone = group.subgroups.every((sg) => {
      if (sg.requirePr) return sg.status === TaskStatus.DONE;
      const sgTasks = group.tasks.filter((t) => t.subgroupId === sg.id);
      return sg.status === TaskStatus.DONE || (sgTasks.length > 0 && sgTasks.every((t) => t.status === TaskStatus.DONE));
    });
    if (allSubgroupsDone) {
      return 'DONE';
    }
  } else if (group.tasks.length > 0 && group.tasks.every((t) => t.status === TaskStatus.DONE)) {
    return 'DONE';
  }

  // 2. IN_PROGRESS: at least one task in any subgroup (or directly in the group) is IN_PROGRESS, IN_REVIEW, or DONE,
  //    or at least one subgroup is IN_REVIEW / DONE.
  const hasStartedTask = group.tasks.some(
    (t) =>
      t.status === TaskStatus.IN_PROGRESS ||
      t.status === TaskStatus.IN_REVIEW ||
      t.status === TaskStatus.DONE
  );
  const hasStartedSubgroup = group.subgroups.some(
    (sg) => sg.status === TaskStatus.IN_REVIEW || sg.status === TaskStatus.DONE
  );
  if (hasStartedTask || hasStartedSubgroup || group.status === TaskStatus.IN_REVIEW) {
    return 'IN_PROGRESS';
  }

  // 3. WAITING: group exists, no work has started yet.
  return 'WAITING';
}

export async function listTeamGroups(teamId: string) {
  const groups = await prisma.taskGroup.findMany({
    where: { teamId },
    orderBy: { createdAt: 'asc' },
    include: {
      assignee: { select: { id: true, name: true } },
      reviewer: { select: { id: true, name: true } },
      tasks: { select: { status: true, subgroupId: true } },
      _count: { select: { tasks: true } },
      subgroups: {
        orderBy: { createdAt: 'asc' },
        include: {
          assignee: { select: { id: true, name: true } },
          reviewer: { select: { id: true, name: true } },
          _count: { select: { tasks: true } },
        },
      },
    },
  });

  return groups.map((g) => ({
    id: g.id,
    teamId: g.teamId,
    name: g.name,
    shortDescription: g.shortDescription,
    fullDescription: g.fullDescription,
    requirePr: g.requirePr,
    status: g.status,
    computedStatus: computeGroupStatus(g),
    prUrl: g.prUrl,
    reviewerId: g.reviewerId,
    reviewer: g.reviewer ? { id: g.reviewer.id, name: g.reviewer.name } : null,
    reviewedAt: g.reviewedAt ? g.reviewedAt.toISOString() : null,
    reviewComment: g.reviewComment,
    prSubmittedByRole: g.prSubmittedByRole,
    prSubmittedByMemberId: g.prSubmittedByMemberId,
    color: g.color,
    ...serializeAssignee(g.assignedToLead, g.assignee),
    tasksCount: g._count.tasks,
    createdAt: g.createdAt.toISOString(),
    subgroups: g.subgroups.map((sg) => ({
      id: sg.id,
      teamId: sg.teamId,
      groupId: sg.groupId,
      name: sg.name,
      shortDescription: sg.shortDescription,
      fullDescription: sg.fullDescription,
      requirePr: sg.requirePr,
      status: sg.status,
      prUrl: sg.prUrl,
      reviewerId: sg.reviewerId,
      reviewer: sg.reviewer ? { id: sg.reviewer.id, name: sg.reviewer.name } : null,
      reviewedAt: sg.reviewedAt ? sg.reviewedAt.toISOString() : null,
      reviewComment: sg.reviewComment,
      prSubmittedByRole: sg.prSubmittedByRole,
      prSubmittedByMemberId: sg.prSubmittedByMemberId,
      ...serializeAssignee(sg.assignedToLead, sg.assignee),
      tasksCount: sg._count.tasks,
      createdAt: sg.createdAt.toISOString(),
    })),
  }));
}

export async function createGroup(
  teamId: string,
  input: { name: string; color: string; assigneeId?: string | null }
) {
  const { assigneeId, assignedToLead } = await resolveAssignee(teamId, input.assigneeId);

  const created = await prisma.taskGroup.create({
    data: {
      teamId,
      name: input.name.trim(),
      color: input.color,
      assigneeId,
      assignedToLead,
    },
    include: {
      assignee: { select: { id: true, name: true } },
      _count: { select: { tasks: true } },
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });

  return {
    id: created.id,
    teamId: created.teamId,
    name: created.name,
    color: created.color,
    ...serializeAssignee(created.assignedToLead, created.assignee),
    tasksCount: created._count.tasks,
    createdAt: created.createdAt.toISOString(),
    subgroups: [],
  };
}

export async function updateGroup(
  teamId: string,
  groupId: string,
  input: { name?: string; color?: string; assigneeId?: string | null }
) {
  const existing = await prisma.taskGroup.findFirst({
    where: { id: groupId, teamId },
  });
  if (!existing) {
    throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');
  }

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.color !== undefined) data.color = input.color;
  if (input.assigneeId !== undefined) {
    const resolved = await resolveAssignee(teamId, input.assigneeId);
    data.assigneeId = resolved.assigneeId;
    data.assignedToLead = resolved.assignedToLead;
  }

  const updated = await prisma.taskGroup.update({
    where: { id: groupId },
    data,
    include: {
      assignee: { select: { id: true, name: true } },
      _count: { select: { tasks: true } },
      subgroups: {
        orderBy: { createdAt: 'asc' },
        include: {
          assignee: { select: { id: true, name: true } },
          _count: { select: { tasks: true } },
        },
      },
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });

  return {
    id: updated.id,
    teamId: updated.teamId,
    name: updated.name,
    color: updated.color,
    ...serializeAssignee(updated.assignedToLead, updated.assignee),
    tasksCount: updated._count.tasks,
    createdAt: updated.createdAt.toISOString(),
    subgroups: updated.subgroups.map((sg) => ({
      id: sg.id,
      teamId: sg.teamId,
      groupId: sg.groupId,
      name: sg.name,
      ...serializeAssignee(sg.assignedToLead, sg.assignee),
      tasksCount: sg._count.tasks,
      createdAt: sg.createdAt.toISOString(),
    })),
  };
}

export async function deleteGroup(teamId: string, groupId: string) {
  const existing = await prisma.taskGroup.findFirst({
    where: { id: groupId, teamId },
  });
  if (!existing) {
    throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');
  }

  await prisma.taskGroup.delete({ where: { id: groupId } });
  emitToTeam(teamId, 'team:updated', { teamId });
  return { success: true };
}

export async function createSubgroup(
  teamId: string,
  groupId: string,
  input: { name: string; assigneeId?: string | null }
) {
  const group = await prisma.taskGroup.findFirst({
    where: { id: groupId, teamId },
  });
  if (!group) {
    throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');
  }

  const { assigneeId, assignedToLead } = await resolveAssignee(teamId, input.assigneeId);

  const created = await prisma.taskSubgroup.create({
    data: {
      teamId,
      groupId,
      name: input.name.trim(),
      assigneeId,
      assignedToLead,
    },
    include: {
      assignee: { select: { id: true, name: true } },
      _count: { select: { tasks: true } },
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });

  return {
    id: created.id,
    teamId: created.teamId,
    groupId: created.groupId,
    name: created.name,
    ...serializeAssignee(created.assignedToLead, created.assignee),
    tasksCount: created._count.tasks,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateSubgroup(
  teamId: string,
  subgroupId: string,
  input: { name?: string; assigneeId?: string | null }
) {
  const existing = await prisma.taskSubgroup.findFirst({
    where: { id: subgroupId, teamId },
  });
  if (!existing) {
    throw new AppError('Подгруппа не найдена', 404, 'SUBGROUP_NOT_FOUND');
  }

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.assigneeId !== undefined) {
    const resolved = await resolveAssignee(teamId, input.assigneeId);
    data.assigneeId = resolved.assigneeId;
    data.assignedToLead = resolved.assignedToLead;
  }

  const updated = await prisma.taskSubgroup.update({
    where: { id: subgroupId },
    data,
    include: {
      assignee: { select: { id: true, name: true } },
      _count: { select: { tasks: true } },
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });

  return {
    id: updated.id,
    teamId: updated.teamId,
    groupId: updated.groupId,
    name: updated.name,
    ...serializeAssignee(updated.assignedToLead, updated.assignee),
    tasksCount: updated._count.tasks,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteSubgroup(teamId: string, subgroupId: string) {
  const existing = await prisma.taskSubgroup.findFirst({
    where: { id: subgroupId, teamId },
  });
  if (!existing) {
    throw new AppError('Подгруппа не найдена', 404, 'SUBGROUP_NOT_FOUND');
  }

  await prisma.taskSubgroup.delete({ where: { id: subgroupId } });
  emitToTeam(teamId, 'team:updated', { teamId });
  return { success: true };
}

export async function bulkImport(
  teamId: string,
  input: {
    groups: Array<{
      name: string;
      color: string;
      shortDescription: string;
      fullDescription: string;
      assigneeId?: string | null;
      requirePr: boolean;
      subgroups: Array<{
        name: string;
        shortDescription: string;
        fullDescription: string;
        assigneeId?: string | null;
        requirePr: boolean;
        tasks: Array<{
          title: string;
          shortDescription: string;
          fullDescription: string;
          assigneeId?: string | null;
          requirePr: boolean;
          tagIds: string[];
        }>;
      }>;
      tasks: Array<{
        title: string;
        shortDescription: string;
        fullDescription: string;
        assigneeId?: string | null;
        requirePr: boolean;
        tagIds: string[];
      }>;
    }>;
    tasks: Array<{
      title: string;
      shortDescription: string;
      fullDescription: string;
      assigneeId?: string | null;
      requirePr: boolean;
      tagIds: string[];
    }>;
  }
) {
  const [members, tags] = await Promise.all([
    prisma.member.findMany({ where: { teamId, isActive: true }, select: { id: true } }),
    prisma.tag.findMany({ where: { teamId }, select: { id: true } }),
  ]);

  const validMemberIds = new Set(members.map((m) => m.id));
  const validTagIds = new Set(tags.map((t) => t.id));

  const mapAssignee = (raw?: string | null) => {
    if (!raw) return { assigneeId: null as string | null, assignedToLead: false };
    if (raw === LEAD_ASSIGNEE_ID) return { assigneeId: null as string | null, assignedToLead: true };
    if (validMemberIds.has(raw)) return { assigneeId: raw, assignedToLead: false };
    return { assigneeId: null as string | null, assignedToLead: false };
  };

  let createdGroups = 0;
  let createdSubgroups = 0;
  let createdTasks = 0;

  await prisma.$transaction(async (tx) => {
    for (const grp of input.groups) {
      const grpAssignee = mapAssignee(grp.assigneeId);
      const createdGrp = await tx.taskGroup.create({
        data: {
          teamId,
          name: grp.name.trim().slice(0, 200),
          color: grp.color || '#2563EB',
          shortDescription: (grp.shortDescription || '').trim().slice(0, 500),
          fullDescription: grp.fullDescription || '',
          requirePr: Boolean(grp.requirePr),
          assigneeId: grpAssignee.assigneeId,
          assignedToLead: grpAssignee.assignedToLead,
        },
      });
      createdGroups++;

      // Tasks directly in group root
      for (const task of grp.tasks) {
        const tAssignee = mapAssignee(task.assigneeId ?? grp.assigneeId);
        const filteredTags = Array.from(new Set(task.tagIds)).filter((id) => validTagIds.has(id)).slice(0, 3);
        await tx.task.create({
          data: {
            teamId,
            groupId: createdGrp.id,
            title: task.title.trim().slice(0, 200),
            shortDescription: (task.shortDescription || task.title).trim().slice(0, 500),
            fullDescription: task.fullDescription || '',
            status: tAssignee.assigneeId || tAssignee.assignedToLead ? TaskStatus.ASSIGNED : TaskStatus.OPEN,
            assigneeId: tAssignee.assigneeId,
            assignedToLead: tAssignee.assignedToLead,
            requirePr: Boolean(task.requirePr),
            tags: { create: filteredTags.map((tagId) => ({ tagId })) },
          },
        });
        createdTasks++;
      }

      // Subgroups and their tasks
      for (const sg of grp.subgroups) {
        const sgAssignee = mapAssignee(sg.assigneeId ?? grp.assigneeId);
        const createdSg = await tx.taskSubgroup.create({
          data: {
            teamId,
            groupId: createdGrp.id,
            name: sg.name.trim().slice(0, 200),
            shortDescription: (sg.shortDescription || '').trim().slice(0, 500),
            fullDescription: sg.fullDescription || '',
            requirePr: Boolean(sg.requirePr),
            assigneeId: sgAssignee.assigneeId,
            assignedToLead: sgAssignee.assignedToLead,
          },
        });
        createdSubgroups++;

        for (const task of sg.tasks) {
          const tAssignee = mapAssignee(task.assigneeId ?? sg.assigneeId ?? grp.assigneeId);
          const filteredTags = Array.from(new Set(task.tagIds)).filter((id) => validTagIds.has(id)).slice(0, 3);
          await tx.task.create({
            data: {
              teamId,
              groupId: createdGrp.id,
              subgroupId: createdSg.id,
              title: task.title.trim().slice(0, 200),
              shortDescription: (task.shortDescription || task.title).trim().slice(0, 500),
              fullDescription: task.fullDescription || '',
              status: tAssignee.assigneeId || tAssignee.assignedToLead ? TaskStatus.ASSIGNED : TaskStatus.OPEN,
              assigneeId: tAssignee.assigneeId,
              assignedToLead: tAssignee.assignedToLead,
              requirePr: Boolean(task.requirePr),
              tags: { create: filteredTags.map((tagId) => ({ tagId })) },
            },
          });
          createdTasks++;
        }
      }
    }

    // Standalone top-level tasks
    for (const task of input.tasks) {
      const tAssignee = mapAssignee(task.assigneeId);
      const filteredTags = Array.from(new Set(task.tagIds)).filter((id) => validTagIds.has(id)).slice(0, 3);
      await tx.task.create({
        data: {
          teamId,
          title: task.title.trim().slice(0, 200),
          shortDescription: (task.shortDescription || task.title).trim().slice(0, 500),
          fullDescription: task.fullDescription || '',
          status: tAssignee.assigneeId || tAssignee.assignedToLead ? TaskStatus.ASSIGNED : TaskStatus.OPEN,
          assigneeId: tAssignee.assigneeId,
          assignedToLead: tAssignee.assignedToLead,
          requirePr: Boolean(task.requirePr),
          tags: { create: filteredTags.map((tagId) => ({ tagId })) },
        },
      });
      createdTasks++;
    }
  });

  emitToTeam(teamId, 'team:updated', { teamId });
  return { createdGroups, createdSubgroups, createdTasks };
}

export async function submitContainerPr(
  kind: 'group' | 'subgroup',
  teamId: string,
  id: string,
  user: SessionPayload,
  prUrl: string
) {
  const trimmedUrl = prUrl.trim();
  if (!trimmedUrl || !isValidHttpUrl(trimmedUrl)) {
    throw new AppError(
      'Укажите корректную ссылку на Pull Request (http:// или https://)',
      400,
      'INVALID_PR_URL'
    );
  }

  const sender = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Участник');

  if (kind === 'group') {
    const group = await prisma.taskGroup.findFirst({ where: { id, teamId } });
    if (!group) throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');

    if (user.role === 'MEMBER') {
      const isOwner = group.assigneeId === user.memberId;
      const isCommon = !group.assigneeId && !group.assignedToLead;
      if (!isOwner && !isCommon) {
        throw new AppError('Вы можете отправлять PR только для своих или общих групп', 403, 'FORBIDDEN');
      }
    }

    const updated = await prisma.taskGroup.update({
      where: { id },
      data: {
        prUrl: trimmedUrl,
        status: TaskStatus.IN_REVIEW,
        reviewComment: null,
        prSubmittedByRole: user.role,
        prSubmittedByMemberId: user.role === 'MEMBER' ? (user.memberId ?? null) : null,
      },
      include: {
        assignee: { select: { id: true, name: true } },
        reviewer: { select: { id: true, name: true } },
        _count: { select: { tasks: true } },
      },
    });

    emitToTeam(teamId, 'team:updated', { teamId });

    await createAndEmitNotification({
      teamId,
      type: NotificationType.PR_SUBMITTED,
      targetRole: 'LEAD',
      senderName: sender,
      taskTitle: `Группа: ${updated.name}`,
      message: `${sender} отправил(а) PR группы «${updated.name}» на ревью: ${trimmedUrl}`,
    });

    return {
      id: updated.id,
      status: updated.status,
      prUrl: updated.prUrl,
      reviewerId: updated.reviewerId,
      reviewer: updated.reviewer,
    };
  }

  const subgroup = await prisma.taskSubgroup.findFirst({
    where: { id, teamId },
    include: { group: { select: { assigneeId: true, assignedToLead: true } } },
  });
  if (!subgroup) throw new AppError('Подгруппа не найдена', 404, 'SUBGROUP_NOT_FOUND');

  if (user.role === 'MEMBER') {
    const effectiveAssigneeId = subgroup.assigneeId ?? subgroup.group.assigneeId;
    const effectiveLead = subgroup.assignedToLead || (!subgroup.assigneeId && subgroup.group.assignedToLead);
    const isOwner = effectiveAssigneeId === user.memberId;
    const isCommon = !effectiveAssigneeId && !effectiveLead;
    if (!isOwner && !isCommon) {
      throw new AppError('Вы можете отправлять PR только для своих или общих подгрупп', 403, 'FORBIDDEN');
    }
  }

  const updated = await prisma.taskSubgroup.update({
    where: { id },
    data: {
      prUrl: trimmedUrl,
      status: TaskStatus.IN_REVIEW,
      reviewComment: null,
      prSubmittedByRole: user.role,
      prSubmittedByMemberId: user.role === 'MEMBER' ? (user.memberId ?? null) : null,
    },
    include: {
      assignee: { select: { id: true, name: true } },
      reviewer: { select: { id: true, name: true } },
      _count: { select: { tasks: true } },
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });

  await createAndEmitNotification({
    teamId,
    type: NotificationType.PR_SUBMITTED,
    targetRole: 'LEAD',
    senderName: sender,
    taskTitle: `Подгруппа: ${updated.name}`,
    message: `${sender} отправил(а) PR подгруппы «${updated.name}» на ревью: ${trimmedUrl}`,
  });

  return {
    id: updated.id,
    status: updated.status,
    prUrl: updated.prUrl,
    reviewerId: updated.reviewerId,
    reviewer: updated.reviewer,
  };
}

export async function assignContainerReviewer(
  kind: 'group' | 'subgroup',
  teamId: string,
  id: string,
  reviewerId: string | null
) {
  let targetName = '';
  let ownerAssigneeId: string | null = null;
  let prevReviewerId: string | null = null;
  let currentStatus: TaskStatus = TaskStatus.OPEN;

  if (kind === 'group') {
    const group = await prisma.taskGroup.findFirst({ where: { id, teamId } });
    if (!group) throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');
    targetName = group.name;
    ownerAssigneeId = group.assigneeId;
    prevReviewerId = group.reviewerId;
    currentStatus = group.status;
  } else {
    const subgroup = await prisma.taskSubgroup.findFirst({
      where: { id, teamId },
      include: { group: { select: { assigneeId: true } } },
    });
    if (!subgroup) throw new AppError('Подгруппа не найдена', 404, 'SUBGROUP_NOT_FOUND');
    targetName = subgroup.name;
    ownerAssigneeId = subgroup.assigneeId ?? subgroup.group.assigneeId;
    prevReviewerId = subgroup.reviewerId;
    currentStatus = subgroup.status;
  }

  if (currentStatus !== TaskStatus.IN_REVIEW) {
    throw new AppError('Назначить ревьюера можно только для элемента на ревью', 400);
  }

  let validReviewerId: string | null = null;
  if (reviewerId) {
    if (reviewerId === ownerAssigneeId) {
      throw new AppError(
        'Исполнитель не может ревьюить собственный Pull Request — выберите другого участника',
        400,
        'SELF_REVIEW_FORBIDDEN'
      );
    }
    const member = await prisma.member.findFirst({
      where: { id: reviewerId, teamId, isActive: true },
    });
    if (!member) {
      throw new AppError('Указанный ревьюер не найден в этой команде', 400);
    }
    validReviewerId = member.id;
  }

  if (kind === 'group') {
    await prisma.taskGroup.update({
      where: { id },
      data: { reviewerId: validReviewerId },
    });
  } else {
    await prisma.taskSubgroup.update({
      where: { id },
      data: { reviewerId: validReviewerId },
    });
  }

  emitToTeam(teamId, 'team:updated', { teamId });

  if (validReviewerId && validReviewerId !== prevReviewerId) {
    const label = kind === 'group' ? 'группе' : 'подгруппе';
    await createAndEmitNotification({
      teamId,
      type: NotificationType.REVIEW_ASSIGNED,
      targetRole: 'MEMBER',
      targetMemberId: validReviewerId,
      senderName: 'Тимлид',
      taskTitle: targetName,
      message: `Вам назначено ревью Pull Request по ${label} «${targetName}»`,
    });
  }

  return { success: true };
}

export async function approveContainerReview(
  kind: 'group' | 'subgroup',
  teamId: string,
  id: string,
  user: SessionPayload
) {
  let targetName = '';
  let ownerAssigneeId: string | null = null;
  let currentReviewerId: string | null = null;
  let currentStatus: TaskStatus = TaskStatus.OPEN;

  if (kind === 'group') {
    const group = await prisma.taskGroup.findFirst({ where: { id, teamId } });
    if (!group) throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');
    targetName = group.name;
    ownerAssigneeId = group.assigneeId;
    currentReviewerId = group.reviewerId;
    currentStatus = group.status;
  } else {
    const subgroup = await prisma.taskSubgroup.findFirst({
      where: { id, teamId },
      include: { group: { select: { assigneeId: true } } },
    });
    if (!subgroup) throw new AppError('Подгруппа не найдена', 404, 'SUBGROUP_NOT_FOUND');
    targetName = subgroup.name;
    ownerAssigneeId = subgroup.assigneeId ?? subgroup.group.assigneeId;
    currentReviewerId = subgroup.reviewerId;
    currentStatus = subgroup.status;
  }

  if (currentStatus !== TaskStatus.IN_REVIEW) {
    throw new AppError('Элемент не находится на ревью', 400);
  }

  if (user.role === 'MEMBER') {
    if (user.memberId === ownerAssigneeId) {
      throw new AppError('Нельзя одобрить собственный Pull Request', 403, 'SELF_APPROVE_FORBIDDEN');
    }
    if (currentReviewerId !== user.memberId) {
      throw new AppError('Вы не назначены ревьюером', 403, 'FORBIDDEN');
    }
  }

  if (kind === 'group') {
    await prisma.taskGroup.update({
      where: { id },
      data: { status: TaskStatus.DONE, reviewedAt: new Date(), reviewComment: null },
    });
  } else {
    await prisma.taskSubgroup.update({
      where: { id },
      data: { status: TaskStatus.DONE, reviewedAt: new Date(), reviewComment: null },
    });
  }

  emitToTeam(teamId, 'team:updated', { teamId });

  const approverName = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Ревьюер');
  const label = kind === 'group' ? 'группы' : 'подгруппы';
  if (ownerAssigneeId) {
    await createAndEmitNotification({
      teamId,
      type: NotificationType.PR_APPROVED,
      targetRole: 'MEMBER',
      targetMemberId: ownerAssigneeId,
      senderName: approverName,
      taskTitle: targetName,
      message: `${approverName} одобрил(а) PR ${label} «${targetName}» — отмечено выполненным`,
    });
  }

  return { success: true };
}

export async function requestContainerChanges(
  kind: 'group' | 'subgroup',
  teamId: string,
  id: string,
  user: SessionPayload,
  comment?: string
) {
  let targetName = '';
  let ownerAssigneeId: string | null = null;
  let ownerAssignedToLead = false;
  let submittedByRole: string | null = null;
  let submittedByMemberId: string | null = null;
  let currentReviewerId: string | null = null;
  let currentStatus: TaskStatus = TaskStatus.OPEN;

  if (kind === 'group') {
    const group = await prisma.taskGroup.findFirst({ where: { id, teamId } });
    if (!group) throw new AppError('Группа не найдена', 404, 'GROUP_NOT_FOUND');
    targetName = group.name;
    ownerAssigneeId = group.assigneeId;
    ownerAssignedToLead = group.assignedToLead;
    submittedByRole = group.prSubmittedByRole;
    submittedByMemberId = group.prSubmittedByMemberId;
    currentReviewerId = group.reviewerId;
    currentStatus = group.status;
  } else {
    const subgroup = await prisma.taskSubgroup.findFirst({
      where: { id, teamId },
      include: { group: { select: { assigneeId: true, assignedToLead: true } } },
    });
    if (!subgroup) throw new AppError('Подгруппа не найдена', 404, 'SUBGROUP_NOT_FOUND');
    targetName = subgroup.name;
    ownerAssigneeId = subgroup.assigneeId ?? subgroup.group.assigneeId;
    ownerAssignedToLead = subgroup.assignedToLead || (!subgroup.assigneeId && subgroup.group.assignedToLead);
    submittedByRole = subgroup.prSubmittedByRole;
    submittedByMemberId = subgroup.prSubmittedByMemberId;
    currentReviewerId = subgroup.reviewerId;
    currentStatus = subgroup.status;
  }

  if (currentStatus !== TaskStatus.IN_REVIEW) {
    throw new AppError('Элемент не находится на ревью', 400);
  }

  if (user.role === 'MEMBER') {
    if (user.memberId === ownerAssigneeId) {
      throw new AppError('Нельзя ревьюить собственный Pull Request', 403, 'SELF_REVIEW_FORBIDDEN');
    }
    if (currentReviewerId !== user.memberId) {
      throw new AppError('Вы не назначены ревьюером', 403, 'FORBIDDEN');
    }
  }

  const finalComment = comment?.trim() || DEFAULT_CHANGES_COMMENT;

  if (kind === 'group') {
    await prisma.taskGroup.update({
      where: { id },
      data: { status: TaskStatus.OPEN, reviewerId: null, reviewComment: finalComment },
    });
  } else {
    await prisma.taskSubgroup.update({
      where: { id },
      data: { status: TaskStatus.OPEN, reviewerId: null, reviewComment: finalComment },
    });
  }

  emitToTeam(teamId, 'team:updated', { teamId });

  const reviewerName = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Ревьюер');
  const label = kind === 'group' ? 'группы' : 'подгруппы';
  const message = `${reviewerName} вернул(а) PR ${label} «${targetName}» на доработку: ${finalComment}`;

  const memberTargets = new Set<string>();
  if (ownerAssigneeId) memberTargets.add(ownerAssigneeId);
  if (submittedByRole === 'MEMBER' && submittedByMemberId) {
    memberTargets.add(submittedByMemberId);
  }

  // Fallback for common groups/subgroups: notify members who worked on inner tasks
  if (memberTargets.size === 0 && !ownerAssignedToLead && submittedByRole !== 'LEAD') {
    const innerTasks = await prisma.task.findMany({
      where: kind === 'group' ? { teamId, groupId: id } : { teamId, subgroupId: id },
      select: { assigneeId: true },
    });
    for (const t of innerTasks) {
      if (t.assigneeId && t.assigneeId !== user.memberId) {
        memberTargets.add(t.assigneeId);
      }
    }
  }

  for (const targetMemberId of memberTargets) {
    await createAndEmitNotification({
      teamId,
      type: NotificationType.PR_CHANGES_REQUESTED,
      targetRole: 'MEMBER',
      targetMemberId,
      senderName: reviewerName,
      taskTitle: targetName,
      message,
    });
  }

  if ((ownerAssignedToLead || submittedByRole === 'LEAD') && user.role !== 'LEAD') {
    await createAndEmitNotification({
      teamId,
      type: NotificationType.PR_CHANGES_REQUESTED,
      targetRole: 'LEAD',
      senderName: reviewerName,
      taskTitle: targetName,
      message,
    });
  }

  return { success: true };
}
