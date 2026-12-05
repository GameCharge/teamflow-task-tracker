import { z } from 'zod';

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const memberInputSchema = z.union([
  z
    .string()
    .trim()
    .min(1, 'Имя участника не может быть пустым')
    .max(50, 'Имя участника не должно превышать 50 символов'),
  z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Имя участника не может быть пустым')
      .max(50, 'Имя участника не должно превышать 50 символов'),
    password: z
      .string()
      .min(4, 'Пароль участника должен содержать минимум 4 символа')
      .max(128, 'Пароль слишком длинный'),
  }),
]);

export const createTeamSchema = z.object({
  masterPassword: z.string().min(1, 'Введите мастер-пароль системы'),
  name: z
    .string()
    .trim()
    .min(2, 'Название команды должно содержать минимум 2 символа')
    .max(60, 'Название команды не должно превышать 60 символов'),
  leadPassword: z
    .string()
    .min(4, 'Пароль тимлида должен содержать минимум 4 символа')
    .max(128, 'Пароль слишком длинный'),
  memberPassword: z
    .string()
    .min(4, 'Общий пароль участников должен содержать минимум 4 символа')
    .max(128, 'Пароль слишком длинный')
    .optional(),
  members: z
    .array(memberInputSchema)
    .min(1, 'Добавьте хотя бы одного участника')
    .max(5, 'В команде может быть не более 5 участников'),
});

export const authTeamSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('LEAD'),
    password: z.string().min(1, 'Введите пароль тимлида'),
  }),
  z.object({
    role: z.literal('MEMBER'),
    memberId: z.string().min(1, 'Выберите имя участника'),
    password: z.string().min(1, 'Введите общий пароль команды'),
  }),
]);

export const createMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите имя участника')
    .max(50, 'Имя участника не должно превышать 50 символов'),
  password: z
    .string()
    .min(4, 'Пароль участника должен содержать минимум 4 символа')
    .max(128, 'Пароль слишком длинный'),
});

export const updateMemberPasswordSchema = z.object({
  password: z
    .string()
    .min(4, 'Пароль участника должен содержать минимум 4 символа')
    .max(128, 'Пароль слишком длинный'),
});

export const createBugReportSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Укажите заголовок баг-репорта')
    .max(140, 'Заголовок слишком длинный'),
  description: z
    .string()
    .trim()
    .min(3, 'Опишите проблему подробнее')
    .max(10000, 'Описание слишком длинное'),
  stepsToReproduce: z.string().trim().max(10000).optional().default(''),
  tagId: z.string().nullable().optional(),
  attachments: z
    .array(z.string().regex(/^\/uploads\/bugs\/[a-zA-Z0-9._-]+$/, 'Некорректный путь вложения'))
    .max(5, 'Можно прикрепить не более 5 изображений')
    .optional()
    .default([]),
});

export const updateBugReportStatusSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
});

export const assignReviewerSchema = z.object({
  reviewerId: z.string().nullable(),
});

export const requestChangesSchema = z.object({
  comment: z.string().trim().max(1000).optional().default(''),
});

export const updateAnnouncementSchema = z.object({
  announcement: z.string().trim().max(500, 'Объявление не должно превышать 500 символов').nullable(),
});

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название группы')
    .max(60, 'Название группы не должно превышать 60 символов'),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Цвет должен быть в формате HEX')
    .optional()
    .default('#2563EB'),
  assigneeId: z.string().nullable().optional(),
});

export const updateGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название группы')
    .max(60, 'Название группы не должно превышать 60 символов')
    .optional(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Цвет должен быть в формате HEX')
    .optional(),
  assigneeId: z.string().nullable().optional(),
});

export const createSubgroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название подгруппы')
    .max(60, 'Название подгруппы не должно превышать 60 символов'),
  assigneeId: z.string().nullable().optional(),
});

export const updateSubgroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название подгруппы')
    .max(160, 'Название подгруппы не должно превышать 160 символов')
    .optional(),
  shortDescription: z.string().trim().max(400).optional(),
  fullDescription: z.string().max(25000).optional(),
  requirePr: z.boolean().optional(),
  assigneeId: z.string().nullable().optional(),
});

const importTaskItemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  shortDescription: z.string().trim().max(500).optional().default(''),
  fullDescription: z.string().max(30000).optional().default(''),
  assigneeId: z.string().nullable().optional(),
  requirePr: z.boolean().optional().default(false),
  tagIds: z.array(z.string()).max(3).optional().default([]),
});

const importSubgroupItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  shortDescription: z.string().trim().max(500).optional().default(''),
  fullDescription: z.string().max(30000).optional().default(''),
  assigneeId: z.string().nullable().optional(),
  requirePr: z.boolean().optional().default(false),
  tasks: z.array(importTaskItemSchema).optional().default([]),
});

const importGroupItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional()
    .default('#2563EB'),
  shortDescription: z.string().trim().max(500).optional().default(''),
  fullDescription: z.string().max(30000).optional().default(''),
  assigneeId: z.string().nullable().optional(),
  requirePr: z.boolean().optional().default(false),
  subgroups: z.array(importSubgroupItemSchema).optional().default([]),
  tasks: z.array(importTaskItemSchema).optional().default([]),
});

export const bulkImportSchema = z.object({
  groups: z.array(importGroupItemSchema).optional().default([]),
  tasks: z.array(importTaskItemSchema).optional().default([]),
});

export const createTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название тега')
    .max(30, 'Название тега не должно превышать 30 символов'),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Цвет должен быть в формате HEX (например, #2563EB)'),
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Название задачи должно содержать минимум 2 символа')
    .max(140, 'Название задачи не должно превышать 140 символов'),
  shortDescription: z
    .string()
    .trim()
    .min(1, 'Введите краткое описание')
    .max(300, 'Краткое описание не должно превышать 300 символов'),
  fullDescription: z.string().max(25000, 'Описание слишком длинное').optional().default(''),
  tagIds: z.array(z.string()).max(3, 'Можно выбрать не более 3 тегов').optional().default([]),
  assigneeId: z.string().nullable().optional(),
  groupId: z.string().nullable().optional(),
  subgroupId: z.string().nullable().optional(),
  deadline: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).nullable().optional(),
  requirePr: z.boolean().optional().default(false),
  isPasswordProtected: z.boolean().optional().default(false),
  password: z.string().max(128).optional(),
});

export const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Название задачи должно содержать минимум 2 символа')
    .max(140, 'Название задачи не должно превышать 140 символов')
    .optional(),
  shortDescription: z
    .string()
    .trim()
    .min(1, 'Введите краткое описание')
    .max(300, 'Краткое описание не должно превышать 300 символов')
    .optional(),
  fullDescription: z.string().max(25000, 'Описание слишком длинное').optional(),
  tagIds: z.array(z.string()).max(3, 'Можно выбрать не более 3 тегов').optional(),
  assigneeId: z.string().nullable().optional(),
  groupId: z.string().nullable().optional(),
  subgroupId: z.string().nullable().optional(),
  deadline: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).nullable().optional(),
  requirePr: z.boolean().optional(),
  isPasswordProtected: z.boolean().optional(),
  password: z.string().max(128).optional(),
});

export const unlockTaskSchema = z.object({
  password: z.string().min(1, 'Введите пароль задачи'),
});

export const updateTaskStatusSchema = z.object({
  status: z.enum(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']),
  prUrl: z.string().trim().optional(),
});

export const helpRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(3, 'Опишите сложность подробнее (минимум 3 символа)')
    .max(1000, 'Сообщение не должно превышать 1000 символов'),
});

export const submitContainerPrSchema = z.object({
  prUrl: z.string().trim().min(1, 'Укажите ссылку на Pull Request').max(2000),
});

export const assignContainerReviewerSchema = z.object({
  reviewerId: z.string().nullable(),
});

export const requestContainerChangesSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});
