import { prisma } from '../lib/prisma';
import { hashPassword, verifyMasterPassword, verifyPassword } from '../lib/crypto';
import { signSessionToken } from '../lib/jwt';
import { env } from '../config/env';
import { AppError } from '../middleware/auth';
import { emitToTeam } from '../lib/socket';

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
  memberPassword: string;
  members: string[];
}) {
  if (!verifyMasterPassword(input.masterPassword, env.masterPassword)) {
    throw new AppError('Неверный мастер-пароль системы', 403, 'INVALID_MASTER_PASSWORD');
  }

  const uniqueMembers = Array.from(
    new Map(input.members.map((m) => [m.trim().toLowerCase(), m.trim()])).values()
  ).filter(Boolean);

  if (uniqueMembers.length === 0) {
    throw new AppError('Добавьте хотя бы одного участника', 400);
  }
  if (uniqueMembers.length > 5) {
    throw new AppError('В команде может быть не более 5 активных участников', 400);
  }

  const [leadPasswordHash, memberPasswordHash] = await Promise.all([
    hashPassword(input.leadPassword),
    hashPassword(input.memberPassword),
  ]);

  const team = await prisma.team.create({
    data: {
      name: input.name.trim(),
      leadPasswordHash,
      memberPasswordHash,
      members: {
        create: uniqueMembers.map((name) => ({ name })),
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
        select: { id: true, name: true },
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

  const valid = await verifyPassword(input.password, team.memberPasswordHash);
  if (!valid) {
    throw new AppError('Неверный пароль команды', 401, 'INVALID_CREDENTIALS');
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
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      members: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          name: true,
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
  });

  if (!team) {
    throw new AppError('Команда не найдена', 404, 'TEAM_NOT_FOUND');
  }

  return {
    id: team.id,
    name: team.name,
    members: team.members.map((m) => ({
      id: m.id,
      name: m.name,
      inProgressCount: m._count.tasks,
    })),
    tags: team.tags,
  };
}

export async function addMember(teamId: string, name: string) {
  const activeCount = await prisma.member.count({
    where: { teamId, isActive: true },
  });

  if (activeCount >= 5) {
    throw new AppError('Достигнут лимит: не более 5 активных участников в команде', 400, 'MEMBER_LIMIT');
  }

  const existing = await prisma.member.findFirst({
    where: { teamId, name: { equals: name.trim(), mode: 'insensitive' } },
  });

  let member;
  if (existing) {
    if (existing.isActive) {
      throw new AppError('Участник с таким именем уже есть в команде', 409, 'DUPLICATE_MEMBER');
    }
    member = await prisma.member.update({
      where: { id: existing.id },
      data: { isActive: true, name: name.trim() },
      select: { id: true, name: true },
    });
  } else {
    member = await prisma.member.create({
      data: { teamId, name: name.trim() },
      select: { id: true, name: true },
    });
  }

  emitToTeam(teamId, 'team:updated', { teamId });
  return { ...member, inProgressCount: 0 };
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

export async function deleteTeam(teamId: string, masterPassword: string) {
  if (!verifyMasterPassword(masterPassword, env.masterPassword)) {
    throw new AppError('Неверный мастер-пароль системы', 403, 'INVALID_MASTER_PASSWORD');
  }

  await prisma.team.delete({ where: { id: teamId } });
  return { success: true };
}
