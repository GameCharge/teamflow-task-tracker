import { PrismaClient, TaskStatus } from '@prisma/client';
import { hashPassword } from '../src/lib/crypto';
import { DEFAULT_TAGS } from '../src/services/team.service';

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.team.findUnique({ where: { name: 'Core Platform' } });
  if (existing) {
    console.log('Seed data already exists, skipping.');
    return;
  }

  const [leadHash, memberHash, taskSecretHash, alexHash, mariaHash, dimaHash, elenaHash] =
    await Promise.all([
      hashPassword('lead1234'),
      hashPassword('team1234'),
      hashPassword('secret42'),
      hashPassword('alex1234'),
      hashPassword('maria1234'),
      hashPassword('dima1234'),
      hashPassword('elena1234'),
    ]);

  const team = await prisma.team.create({
    data: {
      name: 'Core Platform',
      leadPasswordHash: leadHash,
      memberPasswordHash: memberHash,
      members: {
        create: [
          { name: 'Алексей', passwordHash: alexHash },
          { name: 'Мария', passwordHash: mariaHash },
          { name: 'Дмитрий', passwordHash: dimaHash },
          { name: 'Елена', passwordHash: elenaHash },
        ],
      },
      tags: {
        create: DEFAULT_TAGS.map((t) => ({ ...t, isDefault: true })),
      },
    },
    include: { members: true, tags: true },
  });

  const byTag = (name: string) => team.tags.find((t) => t.name === name)!.id;
  const alexey = team.members.find((m) => m.name === 'Алексей')!;
  const maria = team.members.find((m) => m.name === 'Мария')!;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const inThreeDays = new Date();
  inThreeDays.setDate(inThreeDays.getDate() + 3);

  await prisma.task.create({
    data: {
      teamId: team.id,
      title: 'Настроить кеширование списка задач в Redis',
      shortDescription: 'Снизить время ответа GET /api/teams/:teamId/tasks до <30ms при пиковой нагрузке.',
      fullDescription: `## Цель\nУменьшить количество повторных запросов в PostgreSQL.\n\n### Чек-лист\n- [ ] Подключить клиент Redis\n- [ ] Добавить инвалидацию при изменении задачи\n- [ ] Покрыть интеграционным тестом\n\n### Пример ключа\n\`\`\`ts\nconst cacheKey = \`team:\${teamId}:tasks\`;\n\`\`\`\n\nДокументация: https://github.com/redis/node-redis`,
      status: TaskStatus.OPEN,
      deadline: inThreeDays,
      requirePr: true,
      isPasswordProtected: false,
      tags: {
        create: [{ tagId: byTag('Бэкенд') }, { tagId: byTag('Фича') }],
      },
    },
  });

  await prisma.task.create({
    data: {
      teamId: team.id,
      title: 'Аудит ключей шифрования и ротация секретов',
      shortDescription: 'Проверить процедуру ротации JWT-секретов без сброса активных сессий.',
      fullDescription: `## Конфиденциальные детали\n\n1. Проверить поддержку \`kid\` в заголовках JWT.\n2. Подготовить скрипт миграции ключей в staging.\n\n- [ ] Проверить HMAC-SHA256 подписи\n- [ ] Обновить документацию в GitLab: https://gitlab.com/example/security-docs`,
      status: TaskStatus.OPEN,
      deadline: tomorrow,
      requirePr: false,
      isPasswordProtected: true,
      passwordHash: taskSecretHash,
      tags: {
        create: [{ tagId: byTag('Бэкенд') }],
      },
    },
  });

  await prisma.task.create({
    data: {
      teamId: team.id,
      title: 'Исправить отступы модальных окон на мобильных экранах',
      shortDescription: 'На ширине 375px нижняя кнопка сохранения частично перекрывается системной панелью.',
      fullDescription: `## Воспроизведение\nОткрыть форму создания задачи на iOS Safari / Android Chrome.\n\n### Ожидаемый результат\n- Внутренний скролл контента\n- Фиксированный футер с кнопками\n\nМакет: https://www.figma.com/file/example-ui-kit`,
      status: TaskStatus.IN_PROGRESS,
      assigneeId: alexey.id,
      deadline: tomorrow,
      requirePr: true,
      isPasswordProtected: false,
      tags: {
        create: [{ tagId: byTag('Фронтенд') }, { tagId: byTag('Баг') }, { tagId: byTag('Дизайн') }],
      },
    },
  });

  await prisma.task.create({
    data: {
      teamId: team.id,
      title: 'Добавить экспорт отчета за спринт',
      shortDescription: 'Сформировать сводку выполненных задач за выбранный период в формате Markdown.',
      fullDescription: `Подготовить утилиту форматирования завершенных задач с ссылками на PR.`,
      status: TaskStatus.DONE,
      assigneeId: maria.id,
      requirePr: true,
      prUrl: 'https://github.com/onewaytasks/app/pull/42',
      isPasswordProtected: false,
      tags: {
        create: [{ tagId: byTag('Фича') }],
      },
    },
  });

  console.log('Seeded demo team "Core Platform" (lead: lead1234, members: team1234, locked task: secret42)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
