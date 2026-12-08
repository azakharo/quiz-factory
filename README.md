# Фабрика опросников (Quiz Factory)

Веб-приложение с асинхронной LLM-генерацией опросников по трендовым темам:
редакционная студия + адаптивный плеер игрока.

> Спецификации: [`doc/spec/PRD.md`](./doc/spec/PRD.md), [`doc/spec/ADR.md`](./doc/spec/ADR.md).
> План реализации: [`doc/implementation-plan.md`](./doc/implementation-plan.md).

---

## Стек

- **Backend:** Node.js 20+, TypeScript, Fastify, Drizzle ORM, BullMQ, OpenRouter API.
- **Frontend:** React 18+, TypeScript, Vite, Tailwind CSS, TanStack Query.
- **Инфраструктура:** PostgreSQL 16, Redis 7 (Docker для локальной разработки).

---

## Структура репозитория

```
02-quiz-factory/
├─ apps/
│  ├─ api/      # Backend (Fastify + Drizzle + BullMQ)
│  └─ web/      # Frontend (Vite + React + Tailwind)
├─ packages/
│  └─ shared/   # Общие типы API contract
├─ doc/         # спецификации и план
├─ docker-compose.dev.yml   # postgres + redis (локальная разработка)
└─ package.json             # npm workspaces
```

---

## Локальная разработка

### 1. Требования

- Node.js 20+ и npm 10+
- Docker (для PostgreSQL и Redis)

### 2. Переменные окружения

```bash
cp .env.example .env
# Заполните OPENROUTER_API_KEY в .env
```

### 3. Запуск инфраструктуры (PostgreSQL + Redis)

```bash
npm run infra:up
```

Это поднимает два контейнера (с healthcheck'ами и volumes):

- `quiz_factory_postgres` — PostgreSQL 16 на `:5432`
- `quiz_factory_redis` — Redis 7 на `:6379`

Остановить: `npm run infra:down`. Логи: `npm run infra:logs`.

### 4. Установка зависимостей

```bash
npm install
```

### 5. Запуск приложения

Backend и frontend запускаются нативно (HMR) на хосте:

```bash
npm run dev
```

> **Примечание:** серверные точки входа (Fastify, Vite) подключаются на последующих
> этапах реализации. На этапе инициализации workspaces содержат заглушки точек входа.

---

## Скрипты

| Команда                | Описание                               |
| ---------------------- | -------------------------------------- |
| `npm run infra:up`     | Поднять postgres + redis в Docker      |
| `npm run infra:down`   | Остановить контейнеры                  |
| `npm run infra:logs`   | Логи контейнеров                       |
| `npm install`          | Установить зависимости всех workspaces |
| `npm run dev`          | Запустить dev-серверы всех workspaces  |
| `npm run build`        | Сборка всех workspaces                 |
| `npm run typecheck`    | Проверка типов во всех workspaces      |
| `npm run lint`         | ESLint по всему репозиторию            |
| `npm run format`       | Prettier форматирование                |
| `npm run format:check` | Проверка форматирования Prettier       |

---

## Этапы реализации

Текущий статус: **Этап 0 — Инициализация проекта** завершён.

Далее — [`doc/implementation-plan.md`](./doc/implementation-plan.md), Этап 1.
