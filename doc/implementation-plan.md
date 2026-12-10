# План реализации «Фабрики опросников» (Quiz Factory)

> Источники требований: [PRD.md](./spec/PRD.md), [ADR.md](./spec/ADR.md).
> План описывает последовательность работ по созданию проекта с нуля (greenfield) до состояния, удовлетворяющего критериям приемки PRD §6.

---

## 0. Результат и границы

**Что входит в объём реализации:**

- Backend API (Fastify + TypeScript) с фоновыми воркерами (BullMQ) и LLM-генерацией через OpenRouter.
- Frontend SPA (React + Vite + Tailwind) — Студия редактора и Плеер игрока.
- База данных PostgreSQL (Drizzle ORM) + Redis для очередей.
- Discovery-сервис (Reddit + Wikipedia/Wikimedia) с персистентным кэшем и seed-данными.
- Асинхронный пайплайн генерации 5 опросников с гранулярным ретраем.
- Data Lineage, защита правок `is_verified`, двойной контур адаптации.
- Локальная гибридная разработка (Docker для БД/Redis, нативный запуск API/Web) и продакшен-конфигурация (4 сервиса в `docker-compose.yml`).

**Что НЕ входит (явно):**

- Реальная публикация опросников во внешние системы (PRD §4.5 — состояние `ready` достаточно).
- OAuth-приложение Reddit (используется публичный JSON).
- Авторизация/аутентификация пользователей (роли `editor`/`player` — логические, без ролевой модели доступа).

---

## 1. Структура репозитория

```
02-quiz-factory/
├─ doc/                    # спецификации и этот план
├─ apps/
│  ├─ api/                 # Backend (Fastify + Drizzle + BullMQ workers)
│  │  ├─ src/
│  │  │  ├─ config/        # env, константы, очереди
│  │  │  ├─ db/            # drizzle schema, миграции, seed
│  │  │  ├─ modules/       # domain-модули (см. §3)
│  │  │  ├─ jobs/          # BullMQ-воркеры и подэтапы генерации
│  │  │  ├─ llm/           # OpenRouter-клиент, промпт-билдеры, JSON-schema
│  │  │  ├─ plugins/       # fastify plugins (cors, error-handler, schema)
│  │  │  └─ server.ts
│  │  ├─ drizzle.config.ts
│  │  └─ package.json
│  └─ web/                 # Frontend (Vite + React + Tailwind)
│     ├─ src/
│     │  ├─ api/           # типизированный API-клиент (boundary Date↔string)
│     │  ├─ components/    # переиспользуемые UI (PascalCase, React.FC, named export)
│     │  ├─ features/
│     │  │  ├─ studio/     # Студия редактора
│     │  │  └─ player/     # Плеер игрока
│     │  ├─ hooks/         # TanStack Query хуки
│     │  ├─ pages/
│     │  ├─ types/
│     │  └─ main.tsx
│     └─ package.json
├─ packages/               # (опционально) shared-типы API contract
├─ docker-compose.dev.yml  # postgres + redis для локальной разработки
├─ docker-compose.yml      # продакшен: postgres, redis, api, web
├─ .env.example
└─ package.json            # workspaces (npm)
```

---

## 2. Этапы реализации

### Этап 0 — Инициализация проекта (0.5–1 день) ✅

- [x] Инициализировать git-структуру, `.gitignore`, `.editorconfig`, `prettier`, `eslint`, `tsconfig.base.json`.
- [x] Настроить npm workspaces (`apps/api`, `apps/web`).
- [x] `.env.example` с переменными: `DATABASE_URL`, `REDIS_URL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `LLM_*` (timeout, retries).
- [x] `docker-compose.dev.yml`: сервисы `postgres:16` и `redis:7` с volume'ами и healthcheck'ами.
- [x] Базовый `README.md` с командами запуска.

### Этап 1 — База данных и схема (1–1.5 дня) ✅

- [x] Настроить Drizzle ORM (`drizzle.config.ts`, типы PostgreSQL).
- [x] Описать схему (соответствие ADR §4):

| Таблица               | Назначение               | Ключевые поля                                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `topics`              | трендовые темы           | `id`, `title`, `subreddit`, `upvotes`, `comments`, `post_url`, `hours_ago`, `trend_score`, `image_url`, `discovered_at`                                                                                                                                                             |
| `source_materials`    | атомарные блоки фактуры  | `id`, `topic_id`, `kind` (text/image), `content`, `source_url`, `image_url`, `license`                                                                                                                                                                                              |
| `quizzes`             | опросники                | `id`, `topic_id`, `format` (`fact_quiz`/`visual_guess`/`true_false`/`deep_lore`/`archetype_test`), `mechanic` (`single_choice`/`media_guess`/`personality_match`), `status` (`generating`/`error`/`draft`/`in_review`/`ready`), `generation_stage`, `failed_stage`, `error_message` |
| `questions`           | вопросы                  | `id`, `quiz_id`, `text`, `options` (JSONB), `correct_option`, `archetype_weights` (JSONB), `difficulty`, `media_url`, `source_material_id`, `source_quote`, `is_verified`                                                                                                           |
| `quiz_attempts`       | прохождения              | `id`, `quiz_id`, `answers` (JSONB), `score`, `difficulty_trace` (JSONB), `result`, `created_at`                                                                                                                                                                                     |
| `adaptation_profiles` | профиль адаптации        | `id`, `name`, `preferred_difficulty`, `max_question_length`, `tone_style`, `custom_instruction`, `is_active`                                                                                                                                                                        |
| `adaptation_logs`     | журнал изменений профиля | `id`, `profile_id`, `changed_field`, `old_value`, `new_value`, `reason`, `created_at`                                                                                                                                                                                               |

- [x] Сгенерировать первую миграцию.
- [x] Реализовать seed-скрипт: при пустой `topics` — 3–4 реальные темы с метриками и картинками (ADR §3.1).

### Этап 2 — Backend: каркас Fastify (0.5–1 день) ✅

- [x] Запустить Fastify-сервер, плагины: `cors`, `helmet` (опц.), единый error-handler, валидация схем через JSON Schema.
- [x] Слой конфигурации (env, типы).
- [x] Подключение Drizzle + пул соединений.
- [x] Подключение Redis-клиента (ioredis) для BullMQ.
- [x] Структура модулей: `topics`, `source_materials`, `quizzes`, `questions`, `attempts`, `adaptation`.
- [x] Базовый healthcheck-эндпоинт `/health`.

### Этап 3 — Discovery Service (1.5–2 дня) ✅

- [x] Reddit-клиент: топ-посты за 24ч из `r/movies`, `r/gaming`, `r/television`, `r/technology` (публичный JSON, без OAuth).
- [x] Wikipedia REST API: поиск статьи по ключевой сущности из тренда, извлечение структурированных абзацев.
- [x] Wikimedia Commons API: поиск лицензионных изображений/постеров.
- [x] Расчёт Trend Score по формуле ADR §3.1:
      `Score = min(100, round((Upvotes*0.6 + Comments*1.5) / max(1, HoursSincePost) * k))`.
- [x] Персистентный кэш в PostgreSQL: сохранение исходных метрик и постов; работа из кэша при сетевых сбоях Reddit/Wikipedia.
- [x] Эндпоинты:
  - `POST /topics/refresh` — обновить список тем.
  - `GET /topics` — список с метриками популярности.
  - `GET /topics/:id` — детально + обоснование популярности.
  - `GET /topics/:id/materials` — собранные материалы.
- [x] Тесты: мок-Reddit/Wikipedia, проверка формулы и кэш-фоллбэка.

### Этап 4 — LLM-уровень (OpenRouter) (1–1.5 дня) ✅

- [x] Клиент OpenRouter с поддержкой Structured Outputs / JSON Schema.
- [x] Конфигурация модели (`OPENROUTER_MODEL`, timeout, retries).
- [x] Промпт-билдеры для 5 форматов:
  1. `fact_quiz` — викторина на факты.
  2. `visual_guess` — медиа-угадайка (использует изображение из Wikimedia).
  3. `true_false` — правда/миф.
  4. `deep_lore` — глубокие детали.
  5. `archetype_test` — личностный тест с весами архетипов.
- [x] Передача в промпт блоков `source_materials` с их `id`; требование от LLM вернуть `sourceMaterialId` и `sourceQuote` на каждый вопрос.
- [x] Валидация ответа LLM по JSON Schema (типы, наличие sourceId, число вопросов, непустые опции).
- [x] Поддержка инъекции `is_verified`-вопросов в промпт как «уже существующие (не дублировать)» для перегенерации.

### Этап 5 — BullMQ-пайплайн генерации (1.5–2 дня) ✅

- [x] Очередь `quiz-generation-queue` и 5 типов джоб по форматам.
- [x] Эндпоинт `POST /topics/:id/quizzes` — создаёт 5 записей `quizzes` (`status=generating`) и ставит 5 независимых джоб.
- [x] Воркер проходит подэтапы: `fetching_context` → `llm_generating` → `validating_media` → `saving`, пишет `generation_stage` в БД.
- [x] На каждом подэтапе:
  - `fetching_context` — выборка `source_materials` по теме + существующих `is_verified`-вопросов.
  - `llm_generating` — вызов OpenRouter через модуль Этапа 4.
  - `validating_media` — проверка доступности URL изображений, fallback при 404.
  - `saving` — атомарная запись вопросов с привязкой `source_material_id` и `source_quote`.
- [x] Обработка ошибок: статус `error`, сохранение `error_message` и `failed_stage`; остальные 4 джоба не падают.
- [x] Эндпоинт `POST /quizzes/:id/retry` — перезапуск конкретной джобы с того подэтапа, где произошёл сбой (без потери `is_verified`-вопросов).
- [x] Эндпоинт поллинга статуса: `GET /topics/:id/quizzes` — 5 опросников с `status`, `generation_stage`, `failed_stage`, `error_message`.
- [x] Интеграционный тест: симуляция падения одного подэтапа + успешный retry.

### Этап 6 — Редактирование и жизненный цикл (1 день) ✅

- [x] Эндпоинты CRUD вопросов:
  - `PATCH /questions/:id` — текст, опции, правильный ответ, объяснение, медиа. Любое изменение ставит `is_verified=true` (ADR §3.3, PRD §4.5 «Защита проверенных фактов»).
  - `POST /questions/:id/verify` — явное подтверждение → `is_verified=true`.
- [x] Эндпоинты управления статусом опросника: `PATCH /quizzes/:id/status` (`draft` → `in_review` → `ready`).
- [x] Эндпоинт перегенерации: `POST /quizzes/:id/regenerate` — генерирует только недостающие вопросы, исключая `is_verified`.
- [x] Гарантия: правки редактора немедленно применяются для следующих прохождений (нет кэширования плеера на уровне вопросов).

### Этап 7 — Плеер игрока и адаптация (Runtime) (1.5–2 дня) ✅

- [x] Эндпоинт `POST /quizzes/:id/attempts` — начало прохождения, возвращает упорядоченный пул вопросов с `difficulty`.
- [x] Эндпоинт `POST /attempts/:id/answer` — приём ответа, обновление `streak`, выбор сложности следующего вопроса (ADR §3.4):
  - `streak >= 2` → следующий вопрос повышенной сложности.
  - ошибка → понижение.
- [x] Расчёт результата по механике:
  - `single_choice` / `media_guess` — сумма баллов за правильные ответы.
  - `personality_match` — сумма весов архетипов → итоговый архетип.
- [x] Сохранение `quiz_attempts.answers`, `score`, `difficulty_trace`, `result`.
- [x] Эндпоинт `GET /attempts/:id` — детальный результат с траекторией сложности.
- [x] Тесты: проверка логики streak и итогового результата для всех 3 механик.

### Этап 8 — Адаптация редактора (System Profile) (1 день) ✅

- [x] CRUD `adaptation_profiles`: `GET /adaptation`, `PATCH /adaptation` (только одна активная запись).
- [x] При `PATCH` — запись события в `adaptation_logs` (`changed_field`, `old_value`, `new_value`, `reason`).
- [x] Инъекция активного профиля в системный промпт всех последующих генераций (Этап 4).
- [x] Автоматический вывод параметров из правок редактора (эвристика: редактор сокращает длинные вопросы → снижение `max_question_length`) → событие в `adaptation_logs` с `reason="auto"`.
- [x] Эндпоинт `GET /adaptation/logs` — журнал изменений для отображения «как это повлияло на систему» (PRD §4.6).

### Этап 9 — Frontend: каркас (0.5–1 день) ✅

- [x] Vite + React + TypeScript, Tailwind, Lucide Icons.
- [x] Настроить TanStack Query (клиент, devtools, defaults: staleTime/refetch для поллинга).
- [x] Типизированный API-клиент в `src/api/`: конвертация `Date ↔ string` только на границе API (правило react_rules.md).
- [x] Роутинг (React Router): `/studio/*` (Студия) и `/play/*` (Плеер) — чёткое визуальное разделение (PRD §5).
- [x] Базовый layout, адаптивная сетка (desktop/mobile).

### Этап 10 — Frontend: Студия редактора (2–2.5 дня) ✅

- [x] **Страница тем** (`/studio/topics`):
  - Ведомость тем, отсортированная по trend_score или по времени публикации (заголовок, источник, метрики, время, оценка).
  - Прикреплённый лист «Расчёт популярности» выбранной строки: метрики, источник, время сбора, `post_url`.
  - Кнопка «Обновить темы» с результатом обновления (живой источник или кэш-фоллбэк).
  - Скелетоны загрузки, пустое состояние, ошибка с повтором.
- [x] **Страница темы** (`/studio/topics/:id`):
  - `source_materials` с разделением на тексты и изображения: фрагмент, лицензия, ссылка на первоисточник.
  - Кнопка «Создать 5 опросников»; при существующем наборе — переход к генерации вместо повторного запуска.
- [x] **Страница опросников темы** (`/studio/topics/:id/quizzes`):
  - Матрица 5 опросников × 4 подэтапа (`fetching_context`/`llm_generating`/`validating_media`/`saving`) в постоянном порядке.
  - Поллинг статусов через TanStack Query, пока есть `generating`.
  - Ошибка в своей ячейке: сообщение, `failed_stage`, кнопка «Повторить этап»; успешные опросники остаются доступными.
- [x] **Страница редактирования опросника** (`/studio/quizzes/:id`):
  - Очередь вопросов; выбранный вопрос — с источником, цитатой (`source_quote`), ссылкой на первоисточник и медиа.
  - Inline-редактирование текста, опций, правильного ответа, объяснения, изображения (уходят только изменённые поля).
  - Кнопка «Подтвердить вопрос» (→ `is_verified`), предупреждение о несохранённых правках.
  - Управление статусом опросника (`draft`/`in_review`/`ready`).
  - Перегенерация с подтверждением и счётчиком защищённых вопросов.
- [x] **Панель адаптации** (`/studio/adaptation`):
  - Параметры профиля с индикатором несохранённых правок и описанием влияния каждого на генерацию.
  - Журнал изменений: параметр, было → стало, время, источник (`manual`/`auto`).

> Чтение для редактора потребовало двух read-эндпоинтов, которых не было в Этапе 6:
> `GET /quizzes/:id` и `GET /quizzes/:id/questions`. Оба используют существующие
> схемы `QuizSchema`/`QuestionSchema`; добавлен `listQuestionsByQuiz` в репозиторий вопросов.

### Этап 11 — Frontend: Плеер игрока (1.5–2 дня) ✅

- [x] **Список опросников** (`/play`): только `ready`-опросники.
- [x] **Прохождение** (`/play/quizzes/:id`):
  - Рендер 3 механик: `single_choice`, `media_guess` (изображение + опции), `personality_match` (вопросы без «неправильных» ответов).
  - Адаптивная сложность: индикатор текущей сложности, переход по `streak`-логике (бэкенд Этапа 7).
  - Мгновенная обратная связь: вердикт, правильный вариант и объяснение вопроса (цитаты источников игроку не показываются).
- [x] **Результат** (`/play/attempts/:id`):
  - Для `single_choice`/`media_guess` — процент верных, число верных и разбор ответов.
  - Для `personality_match` — итоговый архетип + веса.
- [x] Состояния: загрузка, ошибка, пусто, недоступность опросника.
- [x] Адаптивная верстка (mobile-first проверки).

> Плеер потребовал читающей модели API, которой не было в плане:
> `GET /player/catalog` (темы с готовыми опросниками, их пять форматов и счётчики),
> `GET /player/quizzes/:id` (опросник, тема, число вопросов и `canPlay`) и
> `GET /attempts/:id/review` (обзор завершённой попытки: вопросы для разбора и
> соседние опросники; `409`, пока попытка не завершена, поэтому
> `correctOption` не утекает до ответа). `POST /quizzes/:id/attempts` теперь
> возвращает `409 QUIZ_NOT_READY` для неготовых опросников. Прогресс «Пройден»
> хранится в `localStorage` (`quiz-factory:player-history:v1`): у попыток нет
> владельца, поэтому серверная привязка к игроку не вводилась.

### Этап 12 — Интеграция и приёмка (1–1.5 дня) ✅

- [x] Сквозное прохождение 6 критериев приёмки PRD §6:
  1. Выбрать тему → запустить 5 опросников.
  2. Убедиться: 5 разных форматов, ≥2 механики, текст+картинки.
  3. Проверить source_url + source_quote у вопросов.
  4. Пройти опросник от начала до конца → результат.
  5. Отредактировать вопрос → перепройти → правка применилась.
  6. Изменить параметры адаптации → показать влияние на генерацию/прохождение.
- [x] Проверка устойчивости: симуляция сбоя одного подэтапа + retry.
- [x] Проверка адаптивности: desktop + mobile viewport.

> Приёмка пройдена вживую (API + UI, реальный OpenRouter). Генерация 5 форматов
> по теме «Итоги 2026»: 25/25 вопросов с `source_material_id` и `source_quote`,
> `visual_guess` — 5/5 с `media_url`; 3 механики. Прохождение `visual_guess`:
> 5/5, 100 %, траектория сложности `easy → medium → hard` по `streak`. Правка
> вопроса применилась при повторном прохождении и получила `is_verified=true`.
> Профиль адаптации (`maxQuestionLength=60`, `preferredDifficulty=hard`) изменил
> следующую генерацию: максимальная длина вопросов 38–55 символов (до правки —
> до 174), средняя сложность 2.2–2.8 (до правки — 1.8–2.2); изменения записаны в
> `adaptation_logs` (`manual`). Retry после искусственного сбоя
> `validating_media` возобновил джобу с этого подэтапа и сохранил 5 вопросов.
> UI проверен на 1440×900 и 390×844 без горизонтального переполнения и ошибок
> консоли (скриншоты — `artifacts/stage12-*.png`).

### Этап 13 — Продакшен-конфигурация (1 день) ✅

- [x] `Dockerfile` для `api` (мультистейдж Node.js).
- [x] `Dockerfile` для `web` (мультистейдж Vite → Nginx, раздача статики + проксирование `/api`).
- [x] `docker-compose.yml`: 4 сервиса (`postgres`, `redis`, `api`, `web`) с networks, depends_on, healthcheck'ами.
- [x] Переменные окружения для продакшена, секреты (попросить пользователя создать .env.production файл с секретами для продакшена).
- [x] README с инструкцией: локальная разработка (`docker-compose.dev.yml` + нативный запуск). Для продакшен-деплоя на VPS нужно подготовить отдельный MD файл с инструкцией. В основной README можно добавить ссылку на этот файл.

> Прод-стек проверен локально в Docker Desktop (`docker compose --env-file .env.production -f docker-compose.yml up -d --build`):
> 4 контейнера в статусе `healthy`, БД и Redis наружу не публикуются, `web` на `:8080`.
> `api` при старте применил миграции и выполнил seed (4 темы; live-fetch Хабра упал
> → fallback на статичные темы), затем поднялся с worker'ом внутри контейнера.
> Через Nginx-прокси `/api`: генерация 5 опросников (25/25 вопросов с `source_material_id`,
> `visual_guess` 5/5 с `media_url`), retry ранее упавших джоб, перевод опросника в `ready`,
> полное прохождение (5 ответов, траектория `easy → easy → medium → medium → hard`, результат 20 %).
> UI (`/studio/topics`, `/play`) отдаётся из контейнера без ошибок консоли
> (скриншоты — `artifacts/stage13-*.png`).
> Инструкция для VPS — [`deployment.md`](./deployment.md); опциональный
> `docker-compose.ca.yml` — для окружений с TLS-инспектирующим прокси.

---

## 3. Модульная карта backend

| Модуль               | Ответственность                                               | Ключевые эндпоинты                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules/topics`     | Discovery, расчёт trend_score, кэш                            | `GET/POST /topics`, `GET /topics/:id/materials`                                                                                                                      |
| `modules/quizzes`    | CRUD опросников, статусы, запуск генерации, retry, regenerate | `POST /topics/:id/quizzes`, `GET /quizzes/:id`, `GET /quizzes/:id/questions`, `POST /quizzes/:id/retry`, `POST /quizzes/:id/regenerate`, `PATCH /quizzes/:id/status` |
| `modules/questions`  | CRUD вопросов, верификация                                    | `PATCH /questions/:id`, `POST /questions/:id/verify`                                                                                                                 |
| `modules/attempts`   | Прохождения, streak-логика, результат                         | `POST /quizzes/:id/attempts`, `POST /attempts/:id/answer`, `GET /attempts/:id`                                                                                       |
| `modules/adaptation` | Профиль + логи                                                | `GET/PATCH /adaptation`, `GET /adaptation/logs`                                                                                                                      |
| `jobs/generation`    | BullMQ-воркеры 5 форматов, 4 подэтапа                         | (внутренний)                                                                                                                                                         |
| `llm`                | OpenRouter-клиент, промпт-билдеры, JSON Schema                | (внутренний)                                                                                                                                                         |

---

## 4. Карта фронтовых feature-областей

| Feature             | Страницы                                     | Ключевые TanStack Query-хуки                                                                       |
| ------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `studio/topics`     | список тем, детально                         | `useTopics`, `useRefreshTopics`, `useTopic`                                                        |
| `studio/materials`  | материалы темы                               | `useSourceMaterials`                                                                               |
| `studio/quizzes`    | список опросников (прогресс), редактирование | `useQuizzesByTopic` (polling), `useQuiz`, `useUpdateQuestion`, `useVerifyQuestion`, `useRetryQuiz` |
| `studio/adaptation` | профиль + логи                               | `useAdaptationProfile`, `useUpdateAdaptation`, `useAdaptationLogs`                                 |
| `player/quiz`       | список, прохождение, результат               | `usePlayableQuizzes`, `useAttempt`, `useSubmitAnswer`                                              |

---

## 5. Покрытие критериев приёмки (PRD §6)

| Критерий                                   | Этапы реализации |
| ------------------------------------------ | ---------------- |
| 1. Выбор темы + запуск 5 опросников        | 3, 5, 10         |
| 2. 5 форматов, ≥2 механики, текст+картинки | 4, 5, 10         |
| 3. source_url + source_quote у вопросов    | 1, 4, 5, 10      |
| 4. Прохождение + результат                 | 7, 11            |
| 5. Редактирование → перепрохождение        | 6, 10, 11        |
| 6. Влияние адаптации                       | 8, 10, 11        |

---

## 6. Риски и митигация

| Риск                                      | Митигация                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------ |
| Лимиты/сбои Reddit/Wikipedia              | Персистентный кэш в PostgreSQL + fallback (ADR §3.1)                                 |
| Неструктурированный ответ LLM             | Structured Outputs/JSON Schema + валидация на стороне сервера (Этап 4)               |
| Падение одного формата ломает все 5       | 5 независимых BullMQ-джоб (ADR §3.2)                                                 |
| Потеря правок редактора при перегенерации | Флаг `is_verified`, исключение из генерации (ADR §3.3)                               |
| Недоступность изображений Wikimedia       | Подэтап `validating_media` + fallback/пропуск (Этап 5)                               |
| Сложность отладки асинхронного пайплайна  | Гранулярные `generation_stage`/`failed_stage`/`error_message` в БД + поллинг статуса |

---

## 7. Сроки (ориентировочно)

| Блок                             | Этапы     | Оценка         |
| -------------------------------- | --------- | -------------- |
| Инициализация + БД               | 0, 1      | 1.5–2.5 дня    |
| Backend каркас + Discovery       | 2, 3      | 2–3 дня        |
| LLM + Пайплайн                   | 4, 5      | 2.5–3.5 дня    |
| Редактирование + Плеер + Профиль | 6, 7, 8   | 3.5–4 дня      |
| Frontend                         | 9, 10, 11 | 4–5.5 дня      |
| Приёмка + Продакшен              | 12, 13    | 2–2.5 дня      |
| **Итого**                        |           | **15–20 дней** |

Оценки даны для одного разработчика; параллельные потоки (backend / frontend со 2-й недели) могут сократить срок.
