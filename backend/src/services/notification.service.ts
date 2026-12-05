import { NotificationType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitToTeam } from '../lib/socket';
import { sendWebPushToTarget } from '../lib/push';
import type { SessionPayload } from '../lib/jwt';
import { AppError } from '../middleware/auth';

export async function createAndEmitNotification(input: {
  teamId: string;
  type: NotificationType;
  targetRole: 'LEAD' | 'MEMBER';
  targetMemberId?: string | null;
  senderName: string;
  taskId?: string | null;
  taskTitle?: string | null;
  message: string;
}) {
  const notification = await prisma.notification.create({
    data: {
      teamId: input.teamId,
      type: input.type,
      targetRole: input.targetRole,
      targetMemberId: input.targetMemberId ?? null,
      senderName: input.senderName,
      taskId: input.taskId ?? null,
      taskTitle: input.taskTitle ?? null,
      message: input.message,
    },
  });

  const serialized = {
    ...notification,
    createdAt: notification.createdAt.toISOString(),
  };

  emitToTeam(input.teamId, 'notification:new', serialized);

  const pushTitle =
    input.type === NotificationType.TASK_ASSIGNED
      ? 'Новая назначенная задача'
      : input.type === NotificationType.HELP_REQUEST
      ? `${input.senderName} просит помощи`
      : input.type === NotificationType.BUG_REPORT
      ? `${input.senderName} сообщил(а) о баге`
      : input.type === NotificationType.PR_SUBMITTED
      ? 'PR отправлен на ревью'
      : input.type === NotificationType.REVIEW_ASSIGNED
      ? 'Вам назначено ревью PR'
      : input.type === NotificationType.PR_APPROVED
      ? 'Pull Request утверждён'
      : 'PR возвращён на доработку';

  void sendWebPushToTarget({
    teamId: input.teamId,
    targetRole: input.targetRole,
    targetMemberId: input.targetMemberId,
    title: pushTitle,
    body: input.message,
    url: '/',
  });

  return serialized;
}

export async function listNotifications(teamId: string, user: SessionPayload) {
  const where =
    user.role === 'LEAD'
      ? { teamId, targetRole: 'LEAD' }
      : { teamId, targetRole: 'MEMBER', targetMemberId: user.memberId ?? '' };

  const items = await prisma.notification.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  return items.map((n) => ({
    ...n,
    createdAt: n.createdAt.toISOString(),
  }));
}

export async function markNotificationsRead(
  teamId: string,
  user: SessionPayload,
  notificationId?: string
) {
  const where: Record<string, unknown> =
    user.role === 'LEAD'
      ? { teamId, targetRole: 'LEAD' }
      : { teamId, targetRole: 'MEMBER', targetMemberId: user.memberId ?? '' };

  if (notificationId) {
    where.id = notificationId;
  }

  await prisma.notification.updateMany({
    where,
    data: { isRead: true },
  });

  return { success: true };
}

export async function sendHelpRequest(
  taskId: string,
  user: SessionPayload,
  message: string
) {
  if (user.role !== 'MEMBER' || !user.memberName) {
    throw new AppError('Запрос помощи тимлиду доступен только участникам команды', 403, 'FORBIDDEN');
  }

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  return createAndEmitNotification({
    teamId: task.teamId,
    type: NotificationType.HELP_REQUEST,
    targetRole: 'LEAD',
    senderName: user.memberName,
    taskId: task.id,
    taskTitle: task.title,
    message: message.trim(),
  });
}
