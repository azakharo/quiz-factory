# Архитектура «Фабрики опросников»

> Этот документ — обзорная карта архитектуры: какие модули за что отвечают и как
> сущности связаны. Человекочитаемое описание каждой сущности с примерами данных:
> [entities.md](./entities.md). Спецификации: [PRD.md](./spec/PRD.md),
> [ADR.md](./spec/ADR.md). План реализации с указанием, что уже сделано:
> [implementation-plan.md](./implementation-plan.md).

## 1. Уровень системы

```mermaid
flowchart LR
  subgraph Host[Локальная разработка — Windows хост]
    Web[apps/web<br/>Vite + React + Tailwind<br/>Студия + Плеер]
    API[apps/api<br/>Fastify + TS<br/>HTTP + BullMQ workers]
  end

  subgraph Docker[docker-compose.dev.yml]
    PG[(PostgreSQL 16<br/>Drizzle ORM)]
    Redis[(Redis 7<br/>BullMQ queue)]
  end

  ExtReddit[Reddit Public JSON<br/>r/movies, r/gaming, ...]
  ExtWiki[Wikipedia REST +<br/>Wikimedia Commons]
  ExtLLM[OpenRouter / RouterAI API<br/>Structured Outputs]

  Web -- "REST /api (Vite proxy)" --> API
  API -- "drizzle" --> PG
  API -- "BullMQ enqueue" --> Redis
  API -- "poll/exec jobs" --> Redis
  API -- "Discovery" --> ExtReddit
  API -- "Discovery" --> ExtWiki
  API -- "LLM-генерация" --> ExtLLM
```

**Ключевое:** `apps/api` совмещает HTTP-сервер и BullMQ-воркеры в одном Node.js
процессе. Redis — брокер очередей генерации; PostgreSQL — единственный источник
правды (темы, материалы, опросники, вопросы, попытки, профили адаптации).

## 2. Доменные модули backend

Модули регистрируются в [`apps/api/src/modules/index.ts`](../apps/api/src/modules/index.ts)
и подключаются в `server.ts` через `buildApp()`. На Этапе 2 (текущий статус)
каждый модуль только регистрирует URL-префикс — роуты помечены `TODO(Этап N)`.

```mermaid
flowchart TB
  Server[server.ts<br/>buildApp / bootstrap]

  subgraph Plugins
    CORS[cors]
    Helmet[helmet]
    ErrH[error-handler<br/>единая форма ошибок]
    Schema[TypeBox schema provider]
    Health[health]
  end

  subgraph Modules
    Topics[modules/topics<br/>Discovery, trend_score]
    SM[modules/source_materials<br/>материалы темы]
    Quizzes[modules/quizzes<br/>запуск/статус/retry/regenerate]
    Questions[modules/questions<br/>CRUD, verify, is_verified]
    Attempts[modules/attempts<br/>прохождение, streak, результат]
    Adaptation[modules/adaptation<br/>профиль + логи]
  end

  subgraph Internal[Внутренние слои — Этапы 3–8]
    Jobs[jobs/generation<br/>BullMQ-воркеры 5 форматов]
    LLM[llm<br/>OpenRouter/RouterAI клиент + промпты]
    DiscoverySrv[discovery<br/>Reddit + Wikipedia клиент]
  end

  DB[(db/schema.ts<br/>7 таблиц)]
  RedisC[(redis/client.ts)]

  Server --> Plugins
  Server --> Modules
  Topics --> DiscoverySrv
  Quizzes --> Jobs
  Jobs --> LLM
  Jobs --> SM
  Questions --> DB
  Attempts --> DB
  Adaptation --> DB
  Modules --> DB
  Jobs --> RedisC
```

| Модуль                     | Ответственность                                                          | Эндпоинты (план, см. impl-plan §3)                                                                                       |
| -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `modules/topics`           | Discovery, расчёт `trend_score`, кэш в PostgreSQL                        | `GET/POST /topics`, `GET /topics/:id`, `GET /topics/:id/materials`                                                       |
| `modules/source_materials` | Чтение атомарных блоков фактуры по теме                                  | `GET /topics/:id/materials`                                                                                              |
| `modules/quizzes`          | Создание 5 опросников, статусы (`generating`→`ready`), retry, regenerate | `POST /topics/:id/quizzes`, `GET /topics/:id/quizzes`, `GET /quizzes/:id`, `PATCH /quizzes/:id/status`, retry/regenerate |
| `modules/questions`        | CRUD вопросов, верификация (`is_verified`)                               | `PATCH /questions/:id`, `POST /questions/:id/verify`                                                                     |
| `modules/attempts`         | Прохождение, streak-логика адаптации, расчёт результата по механике      | `POST /quizzes/:id/attempts`, `POST /attempts/:id/answer`, `GET /attempts/:id`                                           |
| `modules/adaptation`       | Активный профиль + журнал изменений (`adaptation_logs`)                  | `GET/PATCH /adaptation`, `GET /adaptation/logs`                                                                          |
| `jobs/generation`          | BullMQ-воркеры 5 форматов × 4 подэтапа (внутренний)                      | —                                                                                                                        |
| `llm`                      | Клиент LLM-провайдера (OpenRouter/RouterAI), промпт-билдеры, JSON Schema-валидация (внутренний) | —                                                                                                                        |

## 3. Сущности и связи (ER)

Схема описана в [`apps/api/src/db/schema.ts`](../apps/api/src/db/schema.ts).
Связи (cascade/set-null) заданы в Drizzle `references()` и продублированы в
`relations()` для типизированных запросов.

```mermaid
erDiagram
  topics ||--o{ source_materials : "1:N cascade"
  topics ||--o{ quizzes : "1:N cascade"
  quizzes ||--o{ questions : "1:N cascade"
  quizzes ||--o{ quiz_attempts : "1:N cascade"
  source_materials }o--o| questions : "source_material_id set null"
  adaptation_profiles ||--o{ adaptation_logs : "1:N cascade"

  topics {
    uuid id PK
    varchar title
    varchar subreddit
    int upvotes
    int comments
    text post_url
    int hours_ago
    int trend_score
    text image_url
    timestamptz discovered_at
  }

  source_materials {
    uuid id PK
    uuid topic_id FK
    enum kind "text|image"
    text content
    text source_url
    text image_url
    varchar license
    timestamptz created_at
  }

  quizzes {
    uuid id PK
    uuid topic_id FK
    enum format "fact_quiz|visual_guess|true_false|deep_lore|archetype_test"
    enum mechanic "single_choice|media_guess|personality_match"
    enum status "generating|error|draft|in_review|ready"
    enum generation_stage
    enum failed_stage
    text error_message
    timestamptz created_at
    timestamptz updated_at
  }

  questions {
    uuid id PK
    uuid quiz_id FK
    text text
    jsonb options
    int correct_option "NULL для personality_match"
    jsonb archetype_weights
    enum difficulty "easy|medium|hard"
    text media_url
    text explanation
    uuid source_material_id FK
    text source_quote
    bool is_verified "защита от перегенерации"
    timestamptz created_at
    timestamptz updated_at
  }

  quiz_attempts {
    uuid id PK
    uuid quiz_id FK
    jsonb answers
    int score
    jsonb difficulty_trace
    text result
    timestamptz created_at
  }

  adaptation_profiles {
    uuid id PK
    varchar name
    enum preferred_difficulty
    int max_question_length
    varchar tone_style
    text custom_instruction
    bool is_active
    timestamptz created_at
    timestamptz updated_at
  }

  adaptation_logs {
    uuid id PK
    uuid profile_id FK
    varchar changed_field
    text old_value
    text new_value
    varchar reason "manual|auto"
    timestamptz created_at
  }
```

**Связи, на которые стоит обратить внимание:**

- `topics → source_materials → questions` — сквозная трассировка источника
  (Data Lineage, ADR §3.3). Каждый вопрос ссылается на конкретный материал и
  хранит `source_quote`; `questions.sourceMaterialId` — `set null` при удалении
  материала (вопрос не удаляется).
- `questions.is_verified` — защита от перезаписи при `regenerate`: верифицированные
  вопросы исключаются из выборки для LLM и передаются как «уже существующие».
- `adaptation_profiles` не связана с `quizzes` реляционно — активный профиль
  инжектируется в системный промпт на этапе `llm_generating` (мягкая связь через
  runtime, а не FK).

## 4. Поток генерации 5 опросников

```mermaid
sequenceDiagram
  participant U as Редактор (Web)
  participant Q as modules/quizzes
  participant DB as PostgreSQL
  participant RQ as Redis (BullMQ)
  participant W as jobs/generation worker
  participant L as llm (OpenRouter/RouterAI)
  participant Disc as discovery cache

  U->>Q: POST /topics/:id/quizzes
  Q->>DB: insert 5 quizzes (status=generating)
  Q->>RQ: enqueue 5 jobs (по формату)
  Q-->>U: 202 + список id

  par 5 независимых воркеров
    W->>DB: update generation_stage=fetching_context
    W->>Disc: read source_materials + is_verified questions
    W->>DB: update generation_stage=llm_generating
    W->>L: prompt + materials (id) + profile
    L-->>W: structured JSON (questions, sourceMaterialId, sourceQuote)
    W->>DB: update generation_stage=validating_media
    W->>W: check image URLs (fallback при 404)
    W->>DB: update generation_stage=saving
    W->>DB: insert questions, status=draft
  end

  Note over W,DB: Сбой одного подэтапа → status=error,<br/>failed_stage+error_message сохраняются,<br/>остальные 4 джоба продолжают
  U->>Q: POST /quizzes/:id/retry (при ошибке)
  Q->>RQ: re-enqueue конкретную джобу
```

## 5. Frontend feature-области

```mermaid
flowchart LR
  subgraph Studio[features/studio — Студия редактора]
    STopics[topics<br/>список + детально]
    SMaterials[materials<br/>материалы темы]
    SQuizzes[quizzes<br/>прогресс + редактирование]
    SAdapt[adaptation<br/>профиль + логи]
  end

  subgraph Player[features/player — Плеер игрока]
    PList[список ready-опросников]
    PPlay[прохождение 3 механик]
    PResult[результат + траектория сложности]
  end

  subgraph APIclient[api/ — типизированный клиент]
    Boundary[Date ↔ string только здесь]
  end

  Studio --> APIclient
  Player --> APIclient
  APIclient -- "REST /api" --> APIbackend[(apps/api)]
```

Frontend физически отделён от backend (`apps/web`) и общается только через
типизированный API-клиент в `src/api/`. Конвертация `Date ↔ string` происходит
исключительно на этой границе (правило `react_rules.md`); внутри UI компоненты
работают с нативными `Date`.

## 6. Карта состояний опросника

```mermaid
stateDiagram-v2
  [*] --> generating: POST /topics/:id/quizzes
  generating --> error: сбой подэтапа
  generating --> draft: все подэтапы успешны
  error --> generating: POST /quizzes/:id/retry
  error --> draft: retry успешен
  draft --> in_review: PATCH status
  in_review --> ready: PATCH status
  in_review --> draft: возврат на доработку
  ready --> in_review: отзыв перед публикацией
  ready --> ready: regenerate (is_verified защищены)
```

Состояния соответствуют PRD §4.5: `generating`/`error` — процесс сборки или
фиксация сбоя этапа; `draft`/`in_review` — редактирование и проверка; `ready` —
опросник готов к прохождению в Плеере.
