import { prisma } from '../lib/prisma';
import { hashPassword, verifyMasterPassword, verifyPassword } from '../lib/crypto';
import { signSessionToken } from '../lib/jwt';
import { env } from '../config/env';
import { AppError } from '../middleware/auth';
import { emitToTeam, getTeamOnlineStatus } from '../lib/socket';
import { listTeamGroups } from './group.service';

export const DEFAULT_TAGS = [
  { name: 'Фича', color: '#2563EB' },
  { name: 'Баг', color: '#DC2626' },
  { name: 'Дизайн', color: '#7C3AED' },
  { name: 'Фронтенд', color: '#0891B2' },
  { name: 'Бэкенд', color: '#059669' },
];

export async function listTeams() {
  const teams = await prisma.team.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      createdAt: true,
      members: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true },
      },
      _count: {
        select: {
          tasks: {
            where: {
              status: { not: 'DONE' },
            },
          },
        },
      },
    },
  });

  return teams.map((team) => ({
    id: team.id,
    name: team.name,
    activeTasksCount: team._count.tasks,
    members: team.members,
    createdAt: team.createdAt,
  }));
}

export async function createTeam(input: {
  masterPassword: string;
  name: string;
  leadPassword: string;
  memberPassword?: string;
  members: Array<string | { name: string; password: string }>;
}) {
  if (!verifyMasterPassword(input.masterPassword, env.masterPassword)) {
    throw new AppError('Неверный мастер-пароль системы', 403, 'INVALID_MASTER_PASSWORD');
  }

  const normalized = input.members
    .map((item) =>
      typeof item === 'string'
        ? { name: item.trim(), password: input.memberPassword ?? '' }
        : { name: item.name.trim(), password: item.password }
    )
    .filter((m) => m.name.length > 0);

  const uniqueMembers = Array.from(
    new Map(normalized.map((m) => [m.name.toLowerCase(), m])).values()
  );

  if (uniqueMembers.length === 0) {
    throw new AppError('Добавьте хотя бы одного участника', 400);
  }
  if (uniqueMembers.length > 5) {
    throw new AppError('В команде может быть не более 5 активных участников', 400);
  }

  for (const m of uniqueMembers) {
    if (!m.password || m.password.length < 4) {
      throw new AppError(
        `Укажите пароль (минимум 4 символа) для участника «${m.name}»`,
        400
      );
    }
  }

  const [leadPasswordHash, fallbackMemberHash, hashedMembers] = await Promise.all([
    hashPassword(input.leadPassword),
    hashPassword(input.memberPassword || uniqueMembers[0].password),
    Promise.all(
      uniqueMembers.map(async (m) => ({
        name: m.name,
        passwordHash: await hashPassword(m.password),
      }))
    ),
  ]);

  const team = await prisma.team.create({
    data: {
      name: input.name.trim(),
      leadPasswordHash,
      memberPasswordHash: fallbackMemberHash,
      members: {
        create: hashedMembers,
      },
      tags: {
        create: DEFAULT_TAGS.map((tag) => ({
          name: tag.name,
          color: tag.color,
          isDefault: true,
        })),
      },
    },
    select: {
      id: true,
      name: true,
      createdAt: true,
      members: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true },
      },
    },
  });

  return {
    id: team.id,
    name: team.name,
    activeTasksCount: 0,
    members: team.members,
    createdAt: team.createdAt,
  };
}

export async function authenticateTeam(
  teamId: string,
  input:
    | { role: 'LEAD'; password: string }
    | { role: 'MEMBER'; memberId: string; password: string }
) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      members: {
        where: { isActive: true },
        select: { id: true, name: true, passwordHash: true },
      },
    },
  });

  if (!team) {
    throw new AppError('Команда не найдена', 404, 'TEAM_NOT_FOUND');
  }

  if (input.role === 'LEAD') {
    const valid = await verifyPassword(input.password, team.leadPasswordHash);
    if (!valid) {
      throw new AppError('Неверный пароль тимлида', 401, 'INVALID_CREDENTIALS');
    }

    const token = signSessionToken({
      teamId: team.id,
      role: 'LEAD',
    });

    return {
      token,
      user: {
        teamId: team.id,
        teamName: team.name,
        role: 'LEAD' as const,
        memberId: null,
        memberName: 'Тимлид',
      },
    };
  }

  const member = team.members.find((m) => m.id === input.memberId);
  if (!member) {
    throw new AppError('Выбранный участник не найден в этой команде', 400, 'MEMBER_NOT_FOUND');
  }

  const targetHash = member.passwordHash || team.memberPasswordHash;
  const valid = await verifyPassword(input.password, targetHash);
  if (!valid) {
    throw new AppError('Неверный пароль участника', 401, 'INVALID_CREDENTIALS');
  }

  const token = signSessionToken({
    teamId: team.id,
    role: 'MEMBER',
    memberId: member.id,
    memberName: member.name,
  });

  return {
    token,
    user: {
      teamId: team.id,
      teamName: team.name,
      role: 'MEMBER' as const,
      memberId: member.id,
      memberName: member.name,
    },
  };
}

export async function getTeamWorkspace(teamId: string) {
  const [team, leadInProgressCount, groups] = await Promise.all([
    prisma.team.findUnique({
      where: { id: teamId },
      select: {
        id: true,
        name: true,
        announcement: true,
        announcementUpdatedAt: true,
        leadLastSeenAt: true,
        members: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            lastSeenAt: true,
            _count: {
              select: {
                tasks: {
                  where: {
                    status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
                  },
                },
              },
            },
          },
        },
        tags: {
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            name: true,
            color: true,
            isDefault: true,
          },
        },
      },
    }),
    prisma.task.count({
      where: {
        teamId,
        assignedToLead: true,
        status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
      },
    }),
    listTeamGroups(teamId),
  ]);

  if (!team) {
    throw new AppError('Команда не найдена', 404, 'TEAM_NOT_FOUND');
  }

  const { leadOnline, onlineMemberIds } = getTeamOnlineStatus(teamId);

  return {
    id: team.id,
    name: team.name,
    announcement: team.announcement,
    announcementUpdatedAt: team.announcementUpdatedAt
      ? team.announcementUpdatedAt.toISOString()
      : null,
    leadOnline,
    leadLastSeenAt: team.leadLastSeenAt ? team.leadLastSeenAt.toISOString() : null,
    leadInProgressCount,
    members: team.members.map((m) => ({
      id: m.id,
      name: m.name,
      inProgressCount: m._count.tasks,
      isOnline: onlineMemberIds.has(m.id),
      lastSeenAt: m.lastSeenAt ? m.lastSeenAt.toISOString() : null,
    })),
    tags: team.tags,
    groups,
  };
}

export async function updateAnnouncement(teamId: string, announcement: string | null) {
  const cleaned = announcement && announcement.trim().length > 0 ? announcement.trim() : null;
  const updated = await prisma.team.update({
    where: { id: teamId },
    data: {
      announcement: cleaned,
      announcementUpdatedAt: cleaned ? new Date() : null,
    },
    select: {
      announcement: true,
      announcementUpdatedAt: true,
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });
  return {
    announcement: updated.announcement,
    announcementUpdatedAt: updated.announcementUpdatedAt
      ? updated.announcementUpdatedAt.toISOString()
      : null,
  };
}

export async function addMember(teamId: string, name: string, password: string) {
  const activeCount = await prisma.member.count({
    where: { teamId, isActive: true },
  });

  if (activeCount >= 5) {
    throw new AppError('Достигнут лимит: не более 5 активных участников в команде', 400, 'MEMBER_LIMIT');
  }

  const existing = await prisma.member.findFirst({
    where: { teamId, name: { equals: name.trim(), mode: 'insensitive' } },
  });

  const passwordHash = await hashPassword(password);

  let member;
  if (existing) {
    if (existing.isActive) {
      throw new AppError('Участник с таким именем уже есть в команде', 409, 'DUPLICATE_MEMBER');
    }
    member = await prisma.member.update({
      where: { id: existing.id },
      data: { isActive: true, name: name.trim(), passwordHash },
      select: { id: true, name: true },
    });
  } else {
    member = await prisma.member.create({
      data: { teamId, name: name.trim(), passwordHash },
      select: { id: true, name: true },
    });
  }

  emitToTeam(teamId, 'team:updated', { teamId });
  return { ...member, inProgressCount: 0 };
}

export async function updateMemberPassword(teamId: string, memberId: string, password: string) {
  const member = await prisma.member.findFirst({
    where: { id: memberId, teamId, isActive: true },
  });

  if (!member) {
    throw new AppError('Участник не найден', 404, 'MEMBER_NOT_FOUND');
  }

  const passwordHash = await hashPassword(password);
  await prisma.member.update({
    where: { id: memberId },
    data: { passwordHash },
  });

  return { success: true };
}

export async function removeMember(teamId: string, memberId: string) {
  const member = await prisma.member.findFirst({
    where: { id: memberId, teamId, isActive: true },
  });

  if (!member) {
    throw new AppError('Участник не найден', 404, 'MEMBER_NOT_FOUND');
  }

  await prisma.$transaction([
    prisma.task.updateMany({
      where: {
        teamId,
        assigneeId: memberId,
        status: { not: 'DONE' },
      },
      data: {
        assigneeId: null,
        status: 'OPEN',
      },
    }),
    prisma.member.update({
      where: { id: memberId },
      data: { isActive: false },
    }),
  ]);

  emitToTeam(teamId, 'team:updated', { teamId });
  return { success: true };
}

export async function createTag(teamId: string, input: { name: string; color: string }) {
  const tag = await prisma.tag.create({
    data: {
      teamId,
      name: input.name.trim(),
      color: input.color,
      isDefault: false,
    },
    select: {
      id: true,
      name: true,
      color: true,
      isDefault: true,
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });
  return tag;
}

export async function updateTag(
  teamId: string,
  tagId: string,
  input: { name: string; color: string }
) {
  const existing = await prisma.tag.findFirst({
    where: { id: tagId, teamId },
  });

  if (!existing) {
    throw new AppError('Тег не найден', 404, 'TAG_NOT_FOUND');
  }

  const tag = await prisma.tag.update({
    where: { id: tagId },
    data: {
      name: input.name.trim(),
      color: input.color,
    },
    select: {
      id: true,
      name: true,
      color: true,
      isDefault: true,
    },
  });

  emitToTeam(teamId, 'team:updated', { teamId });
  return tag;
}

export async function deleteTag(teamId: string, tagId: string) {
  const existing = await prisma.tag.findFirst({
    where: { id: tagId, teamId },
  });

  if (!existing) {
    throw new AppError('Тег не найден', 404, 'TAG_NOT_FOUND');
  }

  await prisma.tag.delete({ where: { id: tagId } });
  emitToTeam(teamId, 'team:updated', { teamId });
  return { success: true };
}

export async function deleteTeam(teamId: string, masterPassword: string) {
  if (!verifyMasterPassword(masterPassword, env.masterPassword)) {
    throw new AppError('Неверный мастер-пароль системы', 403, 'INVALID_MASTER_PASSWORD');
  }

  await prisma.team.delete({ where: { id: teamId } });
  return { success: true };
}
