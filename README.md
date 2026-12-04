# OneWay Tasks

Минималистичный мультикомандный таск-трекер для небольших команд разработки (до 5 исполнителей + 1 тимлид) с быстрым доступом без регистрации, защитой задач паролем, контролем Pull Request и обновлением в реальном времени.

## Технологический стек

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, React Markdown (`remark-gfm`), Socket.io Client
- **Backend:** Node.js, Express, TypeScript, Socket.io, Zod, JWT, bcryptjs
- **База данных:** PostgreSQL + Prisma ORM

## Быстрый старт

### 1. Настройка окружения

Скопируйте `backend/.env.example` в `backend/.env` и укажите параметры подключения к PostgreSQL и `MASTER_PASSWORD`:

```env
PORT=4000
DATABASE_URL="postgresql://postgres@127.0.0.1:5432/onewaytasks?schema=public"
JWT_SECRET="your-secret-key"
MASTER_PASSWORD="admin"
CORS_ORIGIN="http://localhost:5173"
```

### 2. Установка зависимостей и инициализация БД

```bash
npm run install:all
npm run db:push
npm run db:seed
```

### 3. Запуск в режиме разработки

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api`

## Демо-данные (после `npm run db:seed`)

- **Мастер-пароль (SuperAdmin):** `admin` (из `backend/.env`)
- **Команда:** `Core Platform`
  - Пароль тимлида: `lead1234`
  - Общий пароль участников: `team1234`
  - Пароль защищенной задачи («Аудит ключей шифрования...»): `secret42`
