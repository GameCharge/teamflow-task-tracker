<div align="center">
  <img src="./frontend/public/icons/icon-192.png" alt="OneWay Tasks Logo" width="84" height="84" style="border-radius: 18px;" />
  <h1>OneWay Tasks</h1>
  <p>
    <strong>Минималистичный мультикомандный таск-трекер для небольших команд разработки</strong><br />
    Minimalist multi-team task tracker for small engineering teams (up to 5 members + 1 team lead)
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/PostgreSQL-Prisma-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL + Prisma" />
    <img src="https://img.shields.io/badge/Realtime-Socket.io-111827?style=flat-square&logo=socket.io&logoColor=white" alt="Socket.io" />
    <img src="https://img.shields.io/badge/PWA-Mobile_Ready-059669?style=flat-square" alt="PWA" />
    <img src="https://img.shields.io/badge/i18n-RU_%2F_EN-7C3AED?style=flat-square" alt="i18n RU/EN" />
  </p>
</div>

---

## О проекте / Overview

**OneWay Tasks** создан для небольших продуктовых и инженерных команд, которым нужен быстрый, чистый инструмент без лишнего шума и громоздкой регистрации.

### Ключевые возможности

- **Быстрый доступ без регистрации:** вход в команду по имени и индивидуальному паролю участника (задаётся тимлидом) или паролю тимлида.
- **Мультикомандность и переключатель:** сохранение активных сессий в нескольких командах одновременно и переключение между ними в один клик прямо из шапки.
- **Строгая изоляция данных:** каждая команда изолирована на уровне сервера по `teamId` из JWT и отдельным комнатам Socket.io (`team:<teamId>`).
- **Однонаправленный поток задач:** взятые и назначенные задачи нельзя вернуть обратно в общие — фокус на доведении задач до результата.
- **Личные задачи участников и вкладка «Баг-репорты»:**
  - Тимлид создаёт общие и назначенные задачи, управляет составом команды (до 5 человек) и личными паролями участников.
  - Участник может создавать задачи лично себе, а также отправлять **баг-репорты** на отдельной вкладке (тег модуля или просто «Баг», шаги воспроизведения, описание).
- **Контроль Pull Request:** для задач с опцией *«Требовать ссылку на PR»* завершение невозможно без валидного URL, после чего на карточке появляется кликабельный бейдж PR.
- **Защита отдельных задач паролем:** полное техническое задание не отдаётся с сервера до проверки индивидуального пароля задачи.
- **Markdown-редактор с контекстным меню по ПКМ:** предпросмотр, чек-листы, блоки кода, бейджи ссылок GitHub/GitLab/Figma и меню по правой кнопке мыши (жирный, курсив, заголовок, чек-лист, код, цитата, ссылка, быстрый выбор тегов).
- **Уведомления и помощь тимлиду:**
  - Модальное окно включения push-уведомлений при входе в команду.
  - Мгновенные уведомления участнику о новой назначенной задаче.
  - Кнопка **«Помощь / Написать тимлиду»** на задаче при возникновении сложности — тимлид сразу получает уведомление с текстом сообщения.
- **PWA и адаптивность (RU / EN):** полноценное веб-приложение для смартфонов (`manifest.webmanifest`, Service Worker, `safe-area`) и мгновенное переключение языка **RU / EN**.

---

## Технологический стек

| Слой | Технологии |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, `react-markdown` + `remark-gfm`, Socket.io Client |
| **Backend** | Node.js, Express, TypeScript, Socket.io, Zod, Helmet, CORS |
| **База данных** | PostgreSQL + Prisma ORM |
| **Безопасность** | JWT (сессии и токены разблокировки задач), `bcryptjs`, `crypto.timingSafeEqual` для мастер-пароля |

---

## Быстрый старт

### 1. Клонирование и установка зависимостей

```bash
git clone git@github.com:GameCharge/teamflow-task-tracker.git
cd teamflow-task-tracker
npm run install:all
```

### 2. Настройка переменных окружения

Скопируйте `backend/.env.example` в `backend/.env`:

```env
PORT=4000
DATABASE_URL="postgresql://postgres:password@127.0.0.1:5432/onewaytasks?schema=public"
JWT_SECRET="replace-with-a-long-random-secret"
MASTER_PASSWORD="admin"
CORS_ORIGIN="http://localhost:5173"
```

### 3. Инициализация PostgreSQL и сид демо-данных

```bash
npm run db:push
npm run db:seed
```

### 4. Запуск в режиме разработки

```bash
npm run dev
```

- **Frontend (Web / Mobile):** `http://localhost:5173` (также доступен по локальному IP в сети)
- **Backend API:** `http://localhost:4000/api`

---

## Демо-доступы (после `npm run db:seed`)

- **Мастер-пароль создания команды (SuperAdmin):** `admin`
- **Команда:** `Core Platform`
  - **Тимлид:** `lead1234`
  - **Участники (индивидуальные пароли):**
    - Алексей — `alex1234`
    - Мария — `maria1234`
    - Дмитрий — `dima1234`
    - Елена — `elena1234`
  - **Пароль защищённой задачи:** `secret42`

---

## Основные API-эндпоинты

| Метод | Путь | Описание |
| :--- | :--- | :--- |
| `GET` | `/api/teams` | Список команд и активных участников |
| `POST` | `/api/teams` | Создание команды (требуется `masterPassword`) |
| `POST` | `/api/teams/:teamId/auth` | Авторизация (`LEAD` или `MEMBER` с личным паролем) |
| `GET` | `/api/teams/:teamId/workspace` | Метаданные команды, участники со счётчиками и теги |
| `POST` | `/api/teams/:teamId/members` | Добавить участника с личным паролем (до 5, только Тимлид) |
| `PATCH` | `/api/teams/:teamId/members/:memberId/password` | Изменить личный пароль участника (только Тимлид) |
| `GET` / `POST` | `/api/teams/:teamId/tasks` | Список задач / создание задачи (участник — только себе) |
| `GET` / `PATCH` / `DELETE` | `/api/tasks/:taskId` | Просмотр, редактирование и удаление задачи |
| `POST` | `/api/tasks/:taskId/unlock` | Разблокировка защищённой паролем задачи |
| `POST` | `/api/tasks/:taskId/take` | Взять общую задачу в работу |
| `PATCH` | `/api/tasks/:taskId/status` | Смена статуса (`IN_PROGRESS`, `DONE` с проверкой PR) |
| `POST` | `/api/tasks/:taskId/help` | Отправить тимлиду сообщение о сложности по задаче |
| `GET` / `POST` | `/api/teams/:teamId/bugs` | Список и создание баг-репортов |
| `PATCH` / `DELETE` | `/api/bugs/:bugId/status` | Обновление статуса / удаление баг-репорта |
| `GET` / `PATCH` | `/api/teams/:teamId/notifications` | Получение и прочтение уведомлений |

---

## Структура проекта

```text
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Модели Team, Member, Tag, Task, BugReport, Notification
│   │   └── seed.ts                # Демо-команда, задачи и индивидуальные пароли
│   └── src/
│       ├── config/                # Переменные окружения
│       ├── lib/                   # Prisma, bcrypt, JWT, Socket.io
│       ├── middleware/            # JWT-авторизация, изоляция команд, обработка ошибок
│       ├── routes/                # REST API (teams, tasks, bugs)
│       ├── services/              # Бизнес-логика (team, task, bugReport, notification)
│       └── utils/                 # Zod-схемы и валидация URL
└── frontend/
    ├── public/                    # Логотип, PWA-иконки, manifest.webmanifest, sw.js
    └── src/
        ├── api/                   # Типизированный HTTP-клиент
        ├── components/            # UI-примитивы, экраны команд, задач, баг-репортов, уведомлений
        ├── context/               # AuthContext (мультисессии), LanguageContext (RU/EN), ToastContext
        ├── hooks/                 # useTeamSocket (Socket.io)
        ├── i18n/                  # Словарь переводов RU / EN
        └── pages/                 # TeamSelectPage, WorkspacePage
```

---

## Лицензия

Распространяется по лицензии, указанной в файле [LICENSE](./LICENSE).
