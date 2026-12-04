import { BugReportStatus, NotificationType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitToTeam } from '../lib/socket';
import type { SessionPayload } from '../lib/jwt';
import { AppError } from '../middleware/auth';
import { createAndEmitNotification } from './notification.service';

const bugInclude = {
  tag: {
    select: {
      id: true,
      name: true,
      color: true,
    },
  },
};

function serializeBug(bug: {
  id: string;
  teamId: string;
  title: string;
  description: string;
  stepsToReproduce: string;
  attachments: string[];
  tagId: string | null;
  tag: { id: string; name: string; color: string } | null;
  reporterName: string;
  reporterMemberId: string | null;
  status: BugReportStatus;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...bug,
    createdAt: bug.createdAt.toISOString(),
    updatedAt: bug.updatedAt.toISOString(),
  };
}

export async function listBugReports(teamId: string) {
  const bugs = await prisma.bugReport.findMany({
    where: { teamId },
    include: bugInclude,
    orderBy: { createdAt: 'desc' },
  });
  return bugs.map(serializeBug);
}

export async function createBugReport(
  teamId: string,
  user: SessionPayload,
  input: {
    title: string;
    description: string;
    stepsToReproduce: string;
    tagId?: string | null;
    attachments?: string[];
  }
) {
  let validTagId: string | null = null;
  if (input.tagId) {
    const tag = await prisma.tag.findFirst({
      where: { id: input.tagId, teamId },
    });
    if (!tag) {
      throw new AppError('Указанный тег не принадлежит этой команде', 400);
    }
    validTagId = tag.id;
  }

  const reporterName = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Участник');

  const bug = await prisma.bugReport.create({
    data: {
      teamId,
      title: input.title.trim(),
      description: input.description.trim(),
      stepsToReproduce: input.stepsToReproduce.trim(),
      attachments: (input.attachments ?? []).slice(0, 5),
      tagId: validTagId,
      reporterName,
      reporterMemberId: user.memberId ?? null,
    },
    include: bugInclude,
  });

  const serialized = serializeBug(bug);
  emitToTeam(teamId, 'bug:created', serialized);

  if (user.role === 'MEMBER') {
    await createAndEmitNotification({
      teamId,
      type: NotificationType.BUG_REPORT,
      targetRole: 'LEAD',
      senderName: reporterName,
      taskTitle: bug.title,
      message: bug.description.slice(0, 240),
    });
  }

  return serialized;
}

export async function updateBugReportStatus(
  bugId: string,
  user: SessionPayload,
  status: BugReportStatus
) {
  const existing = await prisma.bugReport.findUnique({ where: { id: bugId } });
  if (!existing) {
    throw new AppError('Баг-репорт не найден', 404, 'NOT_FOUND');
  }
  if (existing.teamId !== user.teamId) {
    throw new AppError('Нет доступа к данным другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  const updated = await prisma.bugReport.update({
    where: { id: bugId },
    data: { status },
    include: bugInclude,
  });

  const serialized = serializeBug(updated);
  emitToTeam(existing.teamId, 'bug:updated', serialized);
  return serialized;
}

export async function deleteBugReport(bugId: string, user: SessionPayload) {
  const existing = await prisma.bugReport.findUnique({ where: { id: bugId } });
  if (!existing) {
    throw new AppError('Баг-репорт не найден', 404, 'NOT_FOUND');
  }
  if (existing.teamId !== user.teamId) {
    throw new AppError('Нет доступа к данным другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  await prisma.bugReport.delete({ where: { id: bugId } });
  emitToTeam(existing.teamId, 'bug:deleted', { id: bugId });
  return { success: true };
}
