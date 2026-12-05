import { TaskStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/auth';
import { emitToTeam } from '../lib/socket';

const LEAD_ASSIGNEE_ID = '__LEAD__';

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

export async function listTeamGroups(teamId: string) {
  const groups = await prisma.taskGroup.findMany({
    where: { teamId },
    orderBy: { createdAt: 'asc' },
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

  return groups.map((g) => ({
    id: g.id,
    teamId: g.teamId,
    name: g.name,
    shortDescription: g.shortDescription,
    fullDescription: g.fullDescription,
    requirePr: g.requirePr,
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
