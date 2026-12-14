/**
 * Общие типы API-контракта «Фабрики опросников».
 *
 * Здесь лежит только проводной формат (wire format): даты — ISO-строки,
 * как их отдаёт Fastify. Конвертация в `Date` выполняется на границе API
 * во фронтенде (`apps/web/src/api/mappers.ts`), а не в этом пакете.
 *
 * Источник истины — TypeBox-схемы модулей backend
 * (`apps/api/src/modules/<module>/schema.ts`). При изменении схемы обновите
 * соответствующий DTO здесь.
 */

/* ── Общие перечисления ─────────────────────────────────────────────────── */

export type Difficulty = 'easy' | 'medium' | 'hard';

export type QuizFormat =
  | 'fact_quiz'
  | 'visual_guess'
  | 'true_false'
  | 'deep_lore'
  | 'archetype_test';

export type QuizMechanic = 'single_choice' | 'media_guess' | 'personality_match';

export type QuizStatus = 'generating' | 'error' | 'draft' | 'in_review' | 'ready';

export type EditorialQuizStatus = 'draft' | 'in_review' | 'ready';

export type GenerationStage = 'fetching_context' | 'llm_generating' | 'validating_media' | 'saving';

export type AttemptStatus = 'in_progress' | 'completed';

/** Единая форма ошибки backend (`plugins/error-handler.ts`). */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/* ── Healthcheck ────────────────────────────────────────────────────────── */

export type HealthCheckState = 'ok' | 'down';

export interface ApiHealthDto {
  status: 'ok' | 'degraded';
  checks: {
    db: HealthCheckState;
    redis: HealthCheckState;
  };
  uptime: number;
}

/* ── Темы и материалы ───────────────────────────────────────────────────── */

export interface TopicDto {
  id: string;
  title: string;
  source: string;
  upvotes: number;
  comments: number;
  postUrl: string;
  hoursAgo: number;
  trendScore: number;
  imageUrl: string | null;
  discoveredAt: string;
  popularityExplanation: string;
}

export interface SourceMaterialDto {
  id: string;
  topicId: string;
  kind: 'text' | 'image';
  content: string;
  sourceUrl: string;
  imageUrl: string | null;
  license: string | null;
  createdAt: string;
}

export interface RefreshTopicsResultDto {
  saved: number;
  updated: number;
  source: 'live' | 'cache';
  fallbackReason?: string;
}

/* ── Опросники ──────────────────────────────────────────────────────────── */

export interface QuizDto {
  id: string;
  topicId: string;
  format: QuizFormat;
  mechanic: QuizMechanic;
  status: QuizStatus;
  generationStage: GenerationStage | null;
  failedStage: GenerationStage | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ── Вопросы ────────────────────────────────────────────────────────────── */

export interface QuestionDto {
  id: string;
  quizId: string;
  text: string;
  options: string[];
  correctOption: number | null;
  archetypeWeights: Record<string, number>[] | null;
  difficulty: Difficulty;
  mediaUrl: string | null;
  explanation: string | null;
  sourceMaterialId: string | null;
  sourceQuote: string | null;
  /** Ссылка на первоисточник, открытая на цитате/абзаце (Text Fragments). */
  sourceDeeplink: string | null;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Тело `PATCH /questions/:id` — хотя бы одно поле. */
export interface UpdateQuestionInput {
  text?: string;
  options?: string[];
  correctOption?: number | null;
  explanation?: string | null;
  mediaUrl?: string | null;
  difficulty?: Difficulty;
}

/* ── Прохождения ────────────────────────────────────────────────────────── */

/** Вопрос в прохождении: правильный ответ не раскрывается. */
export interface AttemptQuestionDto {
  id: string;
  text: string;
  options: string[];
  difficulty: Difficulty;
  mediaUrl: string | null;
}

export interface StartAttemptResponseDto {
  attemptId: string;
  quizId: string;
  mechanic: QuizMechanic;
  questions: AttemptQuestionDto[];
}

export interface SubmitAnswerInput {
  questionId: string;
  selectedOption: number;
}

export interface ScoreResultDto {
  type: 'score';
  correct: number;
  total: number;
  percentage: number;
}

export interface ArchetypeResultDto {
  type: 'archetype';
  archetype: string | null;
  weights: Record<string, number>;
}

export type AttemptResultDto = ScoreResultDto | ArchetypeResultDto;

export interface AnswerFeedbackDto {
  attemptId: string;
  questionId: string;
  isCorrect: boolean | null;
  correctOption: number | null;
  explanation: string | null;
  score: number;
  streak: number;
  nextQuestion: AttemptQuestionDto | null;
  completed: boolean;
  result: AttemptResultDto | null;
}

export interface AttemptAnswerDto {
  questionId: string;
  selectedOption: number;
  isCorrect: boolean | null;
  difficulty: Difficulty;
}

export interface DifficultyTraceEntryDto {
  questionId: string;
  difficulty: Difficulty;
  isCorrect: boolean | null;
  streak: number;
}

export interface AttemptDetailDto {
  id: string;
  quizId: string;
  mechanic: QuizMechanic;
  status: AttemptStatus;
  score: number;
  answers: AttemptAnswerDto[];
  difficultyTrace: DifficultyTraceEntryDto[];
  result: AttemptResultDto | null;
  createdAt: string;
}

/* ── Адаптация редактора ────────────────────────────────────────────────── */

export interface AdaptationProfileDto {
  id: string;
  name: string;
  preferredDifficulty: Difficulty;
  maxQuestionLength: number;
  toneStyle: string;
  customInstruction: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Тело `PATCH /adaptation` — хотя бы одно поле. */
export interface UpdateAdaptationInput {
  preferredDifficulty?: Difficulty;
  maxQuestionLength?: number;
  toneStyle?: string;
  customInstruction?: string | null;
}

export interface AdaptationLogDto {
  id: string;
  profileId: string;
  changedField: string;
  oldValue: string | null;
  newValue: string | null;
  reason: string;
  createdAt: string;
}

export interface AdaptationLogsResponseDto {
  logs: AdaptationLogDto[];
}

/* ── Плеер игрока ───────────────────────────────────────────────────────── */

/**
 * Тема каталога плеера: метрики и все её опросники.
 *
 * Отдаются все пять форматов, чтобы плеер показал и те, что ещё готовятся.
 * Темы без готовых опросников в каталог не попадают (PRD §4.3).
 */
export interface PlayerCatalogTopicDto {
  topic: TopicDto;
  quizzes: QuizDto[];
  readyCount: number;
}

export interface PlayerCatalogDto {
  counts: {
    topics: number;
    readyQuizzes: number;
  };
  topics: PlayerCatalogTopicDto[];
}

/** Контекст прохождения: право на игру решает сервер, а не UI. */
export interface PlayerQuizContextDto {
  quiz: QuizDto;
  topic: TopicDto;
  questionCount: number;
  canPlay: boolean;
}

/**
 * Обзор завершённой попытки для экрана результата.
 *
 * Вопросы отдаются только после завершения, чтобы `correctOption` не был
 * доступен игроку во время прохождения.
 */
export interface AttemptReviewDto {
  attempt: AttemptDetailDto;
  quiz: QuizDto;
  topic: TopicDto;
  questions: QuestionDto[];
  relatedQuizzes: QuizDto[];
}
