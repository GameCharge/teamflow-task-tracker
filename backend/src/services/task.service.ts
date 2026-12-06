import { NotificationType, TaskStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { hashPassword, verifyPassword } from '../lib/crypto';
import { signTaskUnlockToken, verifyTaskUnlockToken, type SessionPayload } from '../lib/jwt';
import { AppError } from '../middleware/auth';
import { emitToTeam } from '../lib/socket';
import { isValidHttpUrl } from '../utils/validation';
import { createAndEmitNotification } from './notification.service';

const taskInclude = {
  assignee: {
    select: {
      id: true,
      name: true,
      isActive: true,
    },
  },
  reviewer: {
    select: {
      id: true,
      name: true,
      isActive: true,
    },
  },
  group: {
    select: {
      id: true,
      name: true,
      color: true,
    },
  },
  subgroup: {
    select: {
      id: true,
      name: true,
    },
  },
  tags: {
    include: {
      tag: {
        select: {
          id: true,
          name: true,
          color: true,
        },
      },
    },
  },
};

type TaskWithRelations = Awaited<ReturnType<typeof prisma.task.findUnique>> & {
  assignee: { id: string; name: string; isActive: boolean } | null;
  reviewer: { id: string; name: string; isActive: boolean } | null;
  group: { id: string; name: string; color: string } | null;
  subgroup: { id: string; name: string } | null;
  tags: Array<{ tag: { id: string; name: string; color: string } }>;
};

const LEAD_ASSIGNEE_ID = '__LEAD__';
const DEFAULT_CHANGES_COMMENT = 'Причина отправления на доработку находится в комментариях к PR';

function serializeTask(
  task: NonNullable<TaskWithRelations>,
  options: { includeFullDescription: boolean }
) {
  const canExposeFull = !task.isPasswordProtected || options.includeFullDescription;

  const effectiveAssigneeId = task.assignedToLead ? LEAD_ASSIGNEE_ID : task.assigneeId;
  const effectiveAssignee = task.assignedToLead
    ? { id: LEAD_ASSIGNEE_ID, name: 'Тимлид' }
    : task.assignee
    ? { id: task.assignee.id, name: task.assignee.name }
    : null;

  return {
    id: task.id,
    teamId: task.teamId,
    title: task.title,
    shortDescription: task.shortDescription,
    fullDescription: canExposeFull ? task.fullDescription : null,
    isLocked: task.isPasswordProtected && !options.includeFullDescription,
    status: task.status,
    assigneeId: effectiveAssigneeId,
    assignedToLead: task.assignedToLead,
    assignee: effectiveAssignee,
    reviewerId: task.reviewerId,
    reviewer: task.reviewer ? { id: task.reviewer.id, name: task.reviewer.name } : null,
    reviewedAt: task.reviewedAt ? task.reviewedAt.toISOString() : null,
    reviewComment: task.reviewComment,
    prSubmittedByRole: task.prSubmittedByRole,
    prSubmittedByMemberId: task.prSubmittedByMemberId,
    groupId: task.groupId,
    group: task.group ? { id: task.group.id, name: task.group.name, color: task.group.color } : null,
    subgroupId: task.subgroupId,
    subgroup: task.subgroup ? { id: task.subgroup.id, name: task.subgroup.name } : null,
    deadline: task.deadline ? task.deadline.toISOString() : null,
    requirePr: task.requirePr,
    prUrl: task.prUrl,
    isPasswordProtected: task.isPasswordProtected,
    tags: task.tags.map((t) => t.tag),
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

export async function listTeamTasks(teamId: string, memberIdFilter?: string) {
  const where: Record<string, unknown> = { teamId };
  if (memberIdFilter) {
    where.OR = [{ assigneeId: null }, { assigneeId: memberIdFilter }];
  }

  const tasks = await prisma.task.findMany({
    where,
    include: taskInclude,
    orderBy: [{ createdAt: 'desc' }],
  });

  // Never expose fullDescription of password-protected tasks in list responses
  return tasks.map((task) => serializeTask(task, { includeFullDescription: false }));
}

export async function getTaskById(
  taskId: string,
  user: SessionPayload,
  unlockToken?: string
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: taskInclude,
  });

  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }

  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  const isUnlocked =
    !task.isPasswordProtected ||
    (Boolean(unlockToken) && verifyTaskUnlockToken(unlockToken!, task.id, user.teamId));

  return serializeTask(task, { includeFullDescription: isUnlocked });
}

async function resolveTaskGroupAndSubgroup(
  teamId: string,
  groupId?: string | null,
  subgroupId?: string | null
) {
  if (subgroupId) {
    const sg = await prisma.taskSubgroup.findFirst({
      where: { id: subgroupId, teamId },
    });
    if (!sg) {
      throw new AppError('Указанная подгруппа не принадлежит этой команде', 400);
    }
    return { groupId: sg.groupId, subgroupId: sg.id };
  }
  if (groupId) {
    const grp = await prisma.taskGroup.findFirst({
      where: { id: groupId, teamId },
    });
    if (!grp) {
      throw new AppError('Указанная группа не принадлежит этой команде', 400);
    }
    return { groupId: grp.id, subgroupId: null as string | null };
  }
  return { groupId: null as string | null, subgroupId: null as string | null };
}

export async function createTask(
  teamId: string,
  user: SessionPayload,
  input: {
    title: string;
    shortDescription: string;
    fullDescription: string;
    tagIds: string[];
    assigneeId?: string | null;
    groupId?: string | null;
    subgroupId?: string | null;
    deadline?: string | null;
    requirePr: boolean;
    isPasswordProtected: boolean;
    password?: string;
  }
) {
  if (input.isPasswordProtected && (!input.password || input.password.trim().length < 2)) {
    throw new AppError('Укажите пароль для защищенной задачи (минимум 2 символа)', 400);
  }

  // Members can only create tasks assigned strictly to themselves; Lead can assign to self (__LEAD__) or member
  let validAssigneeId: string | null = null;
  let assignedToLead = false;
  if (user.role === 'MEMBER') {
    if (!user.memberId) {
      throw new AppError('Не удалось определить текущего участника', 403);
    }
    validAssigneeId = user.memberId;
  } else if (input.assigneeId === LEAD_ASSIGNEE_ID) {
    assignedToLead = true;
  } else if (input.assigneeId) {
    const member = await prisma.member.findFirst({
      where: { id: input.assigneeId, teamId, isActive: true },
    });
    if (!member) {
      throw new AppError('Указанный исполнитель не принадлежит этой команде', 400);
    }
    validAssigneeId = member.id;
  }

  // Validate tags belong to this team
  const uniqueTagIds = Array.from(new Set(input.tagIds)).slice(0, 3);
  if (uniqueTagIds.length > 0) {
    const count = await prisma.tag.count({
      where: { id: { in: uniqueTagIds }, teamId },
    });
    if (count !== uniqueTagIds.length) {
      throw new AppError('Один или несколько тегов не принадлежат этой команде', 400);
    }
  }

  const { groupId: resolvedGroupId, subgroupId: resolvedSubgroupId } =
    await resolveTaskGroupAndSubgroup(teamId, input.groupId, input.subgroupId);

  const passwordHash =
    input.isPasswordProtected && input.password
      ? await hashPassword(input.password)
      : null;

  const task = await prisma.task.create({
    data: {
      teamId,
      title: input.title.trim(),
      shortDescription: input.shortDescription.trim(),
      fullDescription: input.fullDescription ?? '',
      status: validAssigneeId || assignedToLead ? TaskStatus.ASSIGNED : TaskStatus.OPEN,
      assigneeId: validAssigneeId,
      assignedToLead,
      groupId: resolvedGroupId,
      subgroupId: resolvedSubgroupId,
      deadline: input.deadline ? new Date(input.deadline) : null,
      requirePr: input.requirePr,
      isPasswordProtected: input.isPasswordProtected,
      passwordHash,
      tags: {
        create: uniqueTagIds.map((tagId) => ({ tagId })),
      },
    },
    include: taskInclude,
  });

  const serialized = serializeTask(task, { includeFullDescription: false });
  emitToTeam(teamId, 'task:created', serialized);
  emitToTeam(teamId, 'team:updated', { teamId });

  if (validAssigneeId && user.role === 'LEAD') {
    await createAndEmitNotification({
      teamId,
      type: NotificationType.TASK_ASSIGNED,
      targetRole: 'MEMBER',
      targetMemberId: validAssigneeId,
      senderName: 'Тимлид',
      taskId: task.id,
      taskTitle: task.title,
      message: `Вам назначена новая задача «${task.title}»`,
    });
  }

  return serializeTask(task, { includeFullDescription: !task.isPasswordProtected });
}

export async function updateTask(
  taskId: string,
  user: SessionPayload,
  input: {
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
) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
  });

  if (!existing) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (existing.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  const data: Record<string, unknown> = {};

  if (input.title !== undefined) data.title = input.title.trim();
  if (input.shortDescription !== undefined) data.shortDescription = input.shortDescription.trim();
  if (input.fullDescription !== undefined) data.fullDescription = input.fullDescription;
  if (input.requirePr !== undefined) data.requirePr = input.requirePr;
  if (input.deadline !== undefined) {
    data.deadline = input.deadline ? new Date(input.deadline) : null;
  }

  if (input.groupId !== undefined || input.subgroupId !== undefined) {
    const resolved = await resolveTaskGroupAndSubgroup(
      existing.teamId,
      input.groupId !== undefined ? input.groupId : existing.groupId,
      input.subgroupId !== undefined ? input.subgroupId : (input.groupId === null ? null : existing.subgroupId)
    );
    data.groupId = resolved.groupId;
    data.subgroupId = resolved.subgroupId;
  }

  if (input.assigneeId !== undefined) {
    if (input.assigneeId === null) {
      if (existing.assigneeId !== null || existing.assignedToLead) {
        throw new AppError(
          'Нельзя вернуть уже назначенную задачу в общие',
          400,
          'CANNOT_RETURN_ASSIGNED'
        );
      }
      data.assigneeId = null;
      data.assignedToLead = false;
    } else if (input.assigneeId === LEAD_ASSIGNEE_ID) {
      data.assigneeId = null;
      data.assignedToLead = true;
      if (existing.status === TaskStatus.OPEN) {
        data.status = TaskStatus.ASSIGNED;
      }
    } else {
      const member = await prisma.member.findFirst({
        where: { id: input.assigneeId, teamId: existing.teamId, isActive: true },
      });
      if (!member) {
        throw new AppError('Указанный исполнитель не принадлежит этой команде', 400);
      }
      data.assigneeId = member.id;
      data.assignedToLead = false;
      if (existing.status === TaskStatus.OPEN) {
        data.status = TaskStatus.ASSIGNED;
      }
    }
  }

  if (input.isPasswordProtected !== undefined) {
    data.isPasswordProtected = input.isPasswordProtected;
    if (!input.isPasswordProtected) {
      data.passwordHash = null;
    } else if (input.password && input.password.trim().length > 0) {
      if (input.password.trim().length < 2) {
        throw new AppError('Пароль задачи должен содержать минимум 2 символа', 400);
      }
      data.passwordHash = await hashPassword(input.password);
    } else if (!existing.passwordHash) {
      throw new AppError('Укажите пароль для защищенной задачи', 400);
    }
  }

  if (input.tagIds !== undefined) {
    const uniqueTagIds = Array.from(new Set(input.tagIds)).slice(0, 3);
    if (uniqueTagIds.length > 0) {
      const count = await prisma.tag.count({
        where: { id: { in: uniqueTagIds }, teamId: existing.teamId },
      });
      if (count !== uniqueTagIds.length) {
        throw new AppError('Один или несколько тегов не принадлежат этой команде', 400);
      }
    }
    data.tags = {
      deleteMany: {},
      create: uniqueTagIds.map((tagId) => ({ tagId })),
    };
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data,
    include: taskInclude,
  });

  const serialized = serializeTask(updated, { includeFullDescription: false });
  emitToTeam(existing.teamId, 'task:updated', serialized);
  emitToTeam(existing.teamId, 'team:updated', { teamId: existing.teamId });

  if (updated.assigneeId && updated.assigneeId !== existing.assigneeId) {
    await createAndEmitNotification({
      teamId: existing.teamId,
      type: NotificationType.TASK_ASSIGNED,
      targetRole: 'MEMBER',
      targetMemberId: updated.assigneeId,
      senderName: 'Тимлид',
      taskId: updated.id,
      taskTitle: updated.title,
      message: `Вам назначена задача «${updated.title}»`,
    });
  }

  return serialized;
}

export async function deleteTask(taskId: string, user: SessionPayload) {
  const existing = await prisma.task.findUnique({ where: { id: taskId } });
  if (!existing) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (existing.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  await prisma.task.delete({ where: { id: taskId } });
  emitToTeam(existing.teamId, 'task:deleted', { id: taskId });
  emitToTeam(existing.teamId, 'team:updated', { teamId: existing.teamId });

  return { success: true };
}

export async function unlockTask(taskId: string, user: SessionPayload, password: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: taskInclude,
  });

  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  if (!task.isPasswordProtected || !task.passwordHash) {
    return {
      task: serializeTask(task, { includeFullDescription: true }),
      unlockToken: signTaskUnlockToken(task.id, task.teamId),
    };
  }

  const valid = await verifyPassword(password, task.passwordHash);
  if (!valid) {
    throw new AppError('Неверный пароль задачи', 401, 'INVALID_TASK_PASSWORD');
  }

  const unlockToken = signTaskUnlockToken(task.id, task.teamId);

  return {
    task: serializeTask(task, { includeFullDescription: true }),
    unlockToken,
  };
}

export async function takeTask(taskId: string, user: SessionPayload) {
  if (user.role === 'MEMBER' && !user.memberId) {
    throw new AppError('Не удалось определить текущего участника', 403, 'FORBIDDEN');
  }

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }
  if (task.assigneeId !== null || task.assignedToLead) {
    throw new AppError('Задача уже назначена другому исполнителю', 409, 'ALREADY_ASSIGNED');
  }
  if (task.status === TaskStatus.DONE) {
    throw new AppError('Нельзя взять уже завершенную задачу', 400);
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data:
      user.role === 'LEAD'
        ? {
            assigneeId: null,
            assignedToLead: true,
            status: TaskStatus.ASSIGNED,
          }
        : {
            assigneeId: user.memberId!,
            assignedToLead: false,
            status: TaskStatus.ASSIGNED,
          },
    include: taskInclude,
  });

  const serialized = serializeTask(updated, { includeFullDescription: false });
  emitToTeam(task.teamId, 'task:updated', serialized);
  emitToTeam(task.teamId, 'team:updated', { teamId: task.teamId });

  return serialized;
}

export async function updateTaskStatus(
  taskId: string,
  user: SessionPayload,
  input: { status: TaskStatus; prUrl?: string }
) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }

  // Members can only change status of their own tasks
  if (user.role === 'MEMBER') {
    if (!task.assigneeId || task.assigneeId !== user.memberId) {
      throw new AppError('Вы можете изменять статус только своих задач', 403, 'FORBIDDEN');
    }
  }

  // Returning assigned/taken tasks to common pool is strictly forbidden
  if (input.status === TaskStatus.OPEN) {
    throw new AppError(
      'Назначенную или взятую задачу нельзя вернуть в общие',
      400,
      'CANNOT_RETURN_ASSIGNED'
    );
  }

  // Completing task or submitting PR for review
  let finalPrUrl = task.prUrl;
  let nextStatus: TaskStatus = input.status;

  if (input.status === TaskStatus.DONE || input.status === TaskStatus.IN_REVIEW) {
    if (task.requirePr) {
      const candidateUrl = input.prUrl?.trim() || task.prUrl?.trim() || '';
      if (!candidateUrl || !isValidHttpUrl(candidateUrl)) {
        throw new AppError(
          'Для отправки на ревью требуется корректная ссылка на Pull Request (http:// или https://)',
          400,
          'PR_REQUIRED'
        );
      }
      finalPrUrl = candidateUrl;
      // Tasks with required PR cannot go directly to DONE — they enter IN_REVIEW until approved by another person
      nextStatus = TaskStatus.IN_REVIEW;
    } else if (input.prUrl?.trim()) {
      if (!isValidHttpUrl(input.prUrl.trim())) {
        throw new AppError('Некорректный формат ссылки на Pull Request', 400, 'INVALID_PR_URL');
      }
      finalPrUrl = input.prUrl.trim();
    }
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      status: nextStatus,
      prUrl: finalPrUrl,
      ...(nextStatus === TaskStatus.IN_REVIEW
        ? {
            reviewComment: null,
            prSubmittedByRole: user.role,
            prSubmittedByMemberId: user.role === 'MEMBER' ? (user.memberId ?? null) : null,
          }
        : nextStatus === TaskStatus.DONE
          ? { reviewComment: null }
          : {}),
    },
    include: taskInclude,
  });

  const serialized = serializeTask(updated, { includeFullDescription: false });
  emitToTeam(task.teamId, 'task:updated', serialized);
  emitToTeam(task.teamId, 'team:updated', { teamId: task.teamId });

  if (nextStatus === TaskStatus.IN_REVIEW && task.status !== TaskStatus.IN_REVIEW) {
    const sender = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Участник');
    await createAndEmitNotification({
      teamId: task.teamId,
      type: NotificationType.PR_SUBMITTED,
      targetRole: 'LEAD',
      senderName: sender,
      taskId: updated.id,
      taskTitle: updated.title,
      message: `${sender} отправил(а) PR на ревью: ${finalPrUrl}`,
    });
  }

  return serialized;
}

export async function assignReviewer(
  taskId: string,
  user: SessionPayload,
  reviewerId: string | null
) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }
  if (task.status !== TaskStatus.IN_REVIEW) {
    throw new AppError('Назначить ревьюера можно только для задачи на ревью', 400);
  }

  let validReviewerId: string | null = null;
  if (reviewerId) {
    if (reviewerId === task.assigneeId) {
      throw new AppError(
        'Исполнитель не может ревьюить собственный Pull Request — выберите другого участника',
        400,
        'SELF_REVIEW_FORBIDDEN'
      );
    }
    const member = await prisma.member.findFirst({
      where: { id: reviewerId, teamId: task.teamId, isActive: true },
    });
    if (!member) {
      throw new AppError('Указанный ревьюер не найден в этой команде', 400);
    }
    validReviewerId = member.id;
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: { reviewerId: validReviewerId },
    include: taskInclude,
  });

  const serialized = serializeTask(updated, { includeFullDescription: false });
  emitToTeam(task.teamId, 'task:updated', serialized);

  if (validReviewerId && validReviewerId !== task.reviewerId) {
    await createAndEmitNotification({
      teamId: task.teamId,
      type: NotificationType.REVIEW_ASSIGNED,
      targetRole: 'MEMBER',
      targetMemberId: validReviewerId,
      senderName: 'Тимлид',
      taskId: updated.id,
      taskTitle: updated.title,
      message: `Вам назначено ревью Pull Request по задаче «${updated.title}»`,
    });
  }

  return serialized;
}

export async function approveReview(taskId: string, user: SessionPayload) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }
  if (task.status !== TaskStatus.IN_REVIEW) {
    throw new AppError('Задача не находится на ревью', 400);
  }

  // Author of the task can never self-approve their own PR
  if (user.role === 'LEAD' && task.assignedToLead) {
    throw new AppError(
      'Нельзя утвердить собственный Pull Request — назначьте участника команды ревьюером',
      403,
      'SELF_APPROVE_FORBIDDEN'
    );
  }
  if (user.role === 'MEMBER') {
    if (user.memberId === task.assigneeId) {
      throw new AppError(
        'Нельзя утвердить собственный Pull Request — требуется проверка другого участника или тимлида',
        403,
        'SELF_APPROVE_FORBIDDEN'
      );
    }
    if (task.reviewerId !== user.memberId) {
      throw new AppError(
        'Утвердить этот Pull Request может только назначенный ревьюер или тимлид',
        403,
        'FORBIDDEN'
      );
    }
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      status: TaskStatus.DONE,
      reviewedAt: new Date(),
      reviewComment: null,
    },
    include: taskInclude,
  });

  const serialized = serializeTask(updated, { includeFullDescription: false });
  emitToTeam(task.teamId, 'task:updated', serialized);
  emitToTeam(task.teamId, 'team:updated', { teamId: task.teamId });

  if (task.assigneeId) {
    const approverName = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Ревьюер');
    await createAndEmitNotification({
      teamId: task.teamId,
      type: NotificationType.PR_APPROVED,
      targetRole: 'MEMBER',
      targetMemberId: task.assigneeId,
      senderName: approverName,
      taskId: updated.id,
      taskTitle: updated.title,
      message: `${approverName} утвердил(а) ваш Pull Request — задача выполнена`,
    });
  }

  return serialized;
}

export async function requestReviewChanges(
  taskId: string,
  user: SessionPayload,
  comment: string
) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) {
    throw new AppError('Задача не найдена', 404, 'TASK_NOT_FOUND');
  }
  if (task.teamId !== user.teamId) {
    throw new AppError('Нет доступа к задаче другой команды', 403, 'TEAM_ISOLATION_VIOLATION');
  }
  if (task.status !== TaskStatus.IN_REVIEW) {
    throw new AppError('Задача не находится на ревью', 400);
  }

  if (user.role === 'MEMBER' && task.reviewerId !== user.memberId) {
    throw new AppError('Вернуть PR на доработку может только назначенный ревьюер или тимлид', 403);
  }

  const finalComment = comment?.trim() || DEFAULT_CHANGES_COMMENT;

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      status: TaskStatus.IN_PROGRESS,
      reviewComment: finalComment,
    },
    include: taskInclude,
  });

  const serialized = serializeTask(updated, { includeFullDescription: false });
  emitToTeam(task.teamId, 'task:updated', serialized);
  emitToTeam(task.teamId, 'team:updated', { teamId: task.teamId });

  const reviewerName = user.role === 'LEAD' ? 'Тимлид' : (user.memberName ?? 'Ревьюер');
  const message = `${reviewerName} вернул(а) PR на доработку: ${finalComment}`;

  const memberTargets = new Set<string>();
  if (task.assigneeId) memberTargets.add(task.assigneeId);
  if (task.prSubmittedByRole === 'MEMBER' && task.prSubmittedByMemberId) {
    memberTargets.add(task.prSubmittedByMemberId);
  }

  for (const targetMemberId of memberTargets) {
    await createAndEmitNotification({
      teamId: task.teamId,
      type: NotificationType.PR_CHANGES_REQUESTED,
      targetRole: 'MEMBER',
      targetMemberId,
      senderName: reviewerName,
      taskId: updated.id,
      taskTitle: updated.title,
      message,
    });
  }

  if (
    (task.assignedToLead || task.prSubmittedByRole === 'LEAD') &&
    user.role !== 'LEAD'
  ) {
    await createAndEmitNotification({
      teamId: task.teamId,
      type: NotificationType.PR_CHANGES_REQUESTED,
      targetRole: 'LEAD',
      senderName: reviewerName,
      taskId: updated.id,
      taskTitle: updated.title,
      message,
    });
  }

  return serialized;
}
