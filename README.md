# Фабрика опросников (Quiz Factory)

Веб-приложение с асинхронной LLM-генерацией опросников по трендовым темам:
редакционная студия + адаптивный плеер игрока.

> Спецификации: [`doc/spec/PRD.md`](./doc/spec/PRD.md), [`doc/spec/ADR.md`](./doc/spec/ADR.md).
> План реализации: [`doc/implementation-plan.md`](./doc/implementation-plan.md).

---

## Стек

- **Backend:** Node.js 20+, TypeScript, Fastify, Drizzle ORM, BullMQ, OpenRouter / RouterAI API.
- **Frontend:** React 18+, TypeScript, Vite, Tailwind CSS, TanStack Query.
- **Инфраструктура:** PostgreSQL 16, Redis 7 (Docker для локальной разработки).

---

## Структура репозитория

```
02-quiz-factory/
├─ apps/
│  ├─ api/      # Backend (Fastify + Drizzle + BullMQ)
│  │  ├─ Dockerfile             # прод-образ API (multi-stage)
│  │  └─ docker-entrypoint.sh   # миграции + seed + запуск сервера
│  └─ web/      # Frontend (Vite + React + Tailwind)
│     ├─ Dockerfile             # прод-образ: Vite build -> Nginx
│     └─ nginx.conf             # статика + проксирование /api
├─ packages/
│  └─ shared/   # Общие типы API contract
├─ doc/         # спецификации, план, инструкция по деплою
├─ docker-compose.dev.yml   # postgres + redis (локальная разработка)
├─ docker-compose.yml       # продакшен: postgres, redis, api, web
├─ docker-compose.ca.yml    # опциональный override для TLS-инспектирующих прокси
└─ package.json             # npm workspaces
```

---

## Локальная разработка

### 1. Требования

- Node.js 20+ и npm 10+
- Docker (для PostgreSQL и Redis)

### 2. Переменные окружения

Единственный `.env` лежит в корне репозитория и читается оттуда:

```bash
cp .env.example .env
# Заполните ключ выбранного LLM-провайдера в .env
```

Backend, drizzle-kit, миграции и seed читают этот корневой файл независимо от
рабочей папки процесса (см. `apps/api/src/config/load-env.ts`). Отдельный
`apps/api/.env` не нужен и не создаётся.

#### Выбор LLM-провайдера

Приложение поддерживает два OpenAI-совместимых провайдера:

- `openrouter` — OpenRouter (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`);
- `routerai` — RouterAI (`ROUTERAI_API_KEY`, `ROUTERAI_MODEL`, `ROUTERAI_BASE_URL`),
  доступен из России без VPN.

Активный провайдер задаётся `LLM_PROVIDER` в `.env`, например:

```bash
LLM_PROVIDER=routerai
ROUTERAI_API_KEY=<ключ из https://routerai.ru/settings/keys>
ROUTERAI_MODEL=deepseek/deepseek-v4.1-flash-1017
```

Нужен ключ только выбранного провайдера. Оба провайдера используют
Structured Outputs (`response_format.json_schema`), поэтому промпты и
валидация ответа общие.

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

Backend и frontend запускаются нативно (HMR) на хосте одной командой:

```bash
npm run dev
```

> **Примечание:** корневой скрипт вызывает `concurrently` и поднимает **оба**
> dev-сервера параллельно. Backend API (Fastify) работает через `tsx watch` на
> порту `API_PORT` (по умолчанию 4000), Frontend (Vite) — на `WEB_PORT`
> (по умолчанию 5173) и проксирует `/api` на API. Ctrl+C останавливает оба процесса.
> Если нужен только один сервис, используйте
> `npm run dev -w @quiz-factory/api` или `npm run dev -w @quiz-factory/web`.
> Студия: `http://localhost:5173/studio/topics`, плеер: `http://localhost:5173/play`.

### 6. База данных (Drizzle ORM)

Схема описана в [`apps/api/src/db/schema.ts`](./apps/api/src/db/schema.ts) (7 таблиц
по ADR §4). Миграции хранятся в [`apps/api/drizzle/`](./apps/api/drizzle) и
версионируются в git.

Команды работают из каталога `apps/api` (см. его `package.json`):

```bash
cd apps/api

# Сгенерировать SQL-миграцию из изменений схемы
npm run db:generate

# Применить миграции к БД (нужен запущенный postgres, см. п.3)
npm run db:migrate

# Заполнить БД seed-данными (3–4 темы с материалами, только если topics пуста)
npm run db:seed

# Интерактивная Drizzle Studio для просмотра/редактирования данных
npm run db:studio
```

---

## Продакшен (Docker Compose)

Полный стек из 4 сервисов (`postgres`, `redis`, `api`, `web`) собирается в образы
и запускается одной командой:

```bash
cp .env.production.example .env.production   # заполнить секреты
npm run prod:up                              # сборка + запуск -> http://localhost:8080
```

- `api` при старте применяет миграции Drizzle и (при `SEED_ON_START=true`)
  наполняет БД seed-данными — после установки сразу есть темы для демонстрации.
- `web` (Nginx) раздаёт статику Vite и проксирует `/api` на сервис `api`.
- БД и Redis наружу не публикуются (только внутри docker-сети).

Подробная инструкция по деплою на VPS (TLS, reverse proxy, бэкапы, обновления,
TLS-инспектирующие прокси): [`doc/deployment.md`](./doc/deployment.md).

---

## Скрипты

| Команда                | Описание                                      |
| ---------------------- | --------------------------------------------- |
| `npm run infra:up`     | Поднять postgres + redis в Docker             |
| `npm run infra:down`   | Остановить контейнеры                         |
| `npm run infra:logs`   | Логи контейнеров                              |
| `npm install`          | Установить зависимости всех workspaces        |
| `npm run dev`          | Backend и frontend параллельно (concurrently) |
| `npm run build`        | Сборка всех workspaces                        |
| `npm run typecheck`    | Проверка типов во всех workspaces             |
| `npm run lint`         | ESLint по всему репозиторию                   |
| `npm run format`       | Prettier форматирование                       |
| `npm run format:check` | Проверка форматирования Prettier              |
| `npm run prod:up`      | Собрать и запустить прод-стек (compose)       |
| `npm run prod:up:ca`   | То же + локальный CA (TLS-инспекция)          |
| `npm run prod:build`   | Только сборка прод-образов                    |
| `npm run prod:down`    | Остановить прод-стек                          |
| `npm run prod:ps`      | Статус прод-контейнеров                       |
| `npm run prod:logs`    | Логи прод-стека                               |

### Команды БД (в `apps/api`)

| Команда               | Описание                                           |
| --------------------- | -------------------------------------------------- |
| `npm run db:generate` | Сгенерировать миграцию из схемы `src/db/schema.ts` |
| `npm run db:migrate`  | Применить миграции из `drizzle/` к БД              |
| `npm run db:seed`     | Seed (3–4 темы + материалы), если `topics` пуста   |
| `npm run db:studio`   | Drizzle Studio (браузерный просмотрщик данных)     |

---

## Этапы реализации

Текущий статус: **Этап 13 — Продакшен-конфигурация** завершён.

Все этапы плана выполнены — [`doc/implementation-plan.md`](./doc/implementation-plan.md).
