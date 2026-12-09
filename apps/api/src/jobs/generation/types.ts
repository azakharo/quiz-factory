/**
 * Общие типы пайплайна генерации опросников (Этап 5, ADR §3.2).
 *
 * Пайплайн разбит на 4 подэтапа и работает через интерфейс
 * `GenerationRepository`, чтобы его можно было протестировать без реальных
 * PostgreSQL/Redis/BullMQ (DI, как в discovery- и LLM-модулях).
 */

import type { GenerationStage, NewQuestion, QuizFormat } from '../../db/schema.js';
import type {
  AdaptationProfileSlot,
  ExistingVerifiedQuestion,
  LlmClient,
  SourceMaterialSlot,
} from '../../llm/index.js';

/** Порядок подэтапов генерации (ADR §3.2). */
export const GENERATION_STAGE_ORDER: readonly GenerationStage[] = [
  'fetching_context',
  'llm_generating',
  'validating_media',
  'saving',
] as const;

/** Данные BullMQ-джобы: один опросник = одна независимая джоба. */
export interface GenerationJobData {
  quizId: string;
  topicId: string;
  format: QuizFormat;
  /**
   * Подэтап, с которого нужно продолжить после сбоя (retry).
   * Отсутствует при первичном запуске.
   */
  retryFromStage?: GenerationStage;
  /**
   * Перегенерация (Этап 6): генерируются только недостающие вопросы,
   * `is_verified`-вопросы сохраняются как есть.
   */
  regenerate?: boolean;
}

/** Минимальные данные темы, нужные пайплайну. */
export interface TopicRef {
  id: string;
  title: string;
}

/** Вопрос с медиа — для подэтапа `validating_media`. */
export interface QuestionMediaRef {
  id: string;
  mediaUrl: string | null;
}

/**
 * Абстракция хранилища для пайплайна.
 *
 * Реализация на Drizzle — `repository.ts`; в тестах подменяется in-memory
 * фейком (см. `pipeline.test.ts`).
 */
export interface GenerationRepository {
  getTopic(topicId: string): Promise<TopicRef | null>;
  listMaterials(topicId: string): Promise<SourceMaterialSlot[]>;
  listVerifiedQuestions(quizId: string): Promise<ExistingVerifiedQuestion[]>;
  /**
   * Активный профиль адаптации редактора (Этап 8). `null` — профиля нет,
   * генерация идёт с дефолтными параметрами.
   */
  getActiveAdaptationProfile(): Promise<AdaptationProfileSlot | null>;
  /** Записать текущий подэтап в `quizzes.generation_stage`. */
  setStage(quizId: string, stage: GenerationStage): Promise<void>;
  /** Атомарно заменить все неверифицированные вопросы результатом генерации. */
  replaceUnverifiedQuestions(quizId: string, questions: NewQuestion[]): Promise<void>;
  /** Неверифицированные вопросы с медиа — вход подэтапа `validating_media`. */
  listUnverifiedMediaQuestions(quizId: string): Promise<QuestionMediaRef[]>;
  updateQuestionMedia(questionId: string, mediaUrl: string | null): Promise<void>;
  /** Успешное завершение: статус `draft`, очистка stage/error. */
  finalizeQuiz(quizId: string): Promise<void>;
  /** Фиксация сбоя: статус `error`, `failed_stage`, `error_message`. */
  failQuiz(quizId: string, stage: GenerationStage, message: string): Promise<void>;
}

/** Проверка доступности медиа-URL (fallback при 404/сетевом сбое). */
export interface MediaValidator {
  isAvailable(url: string): Promise<boolean>;
}

/** Минимальный контракт логгера (Fastify app.log/Pino совместим). */
export interface GenerationLogger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

/** Зависимости пайплайна. */
export interface GenerationDeps {
  repo: GenerationRepository;
  llm: LlmClient;
  mediaValidator: MediaValidator;
  logger?: GenerationLogger;
}

/** Результат успешного прохождения пайплайна. */
export interface GenerationPipelineResult {
  quizId: string;
  format: QuizFormat;
  questionCount: number;
  /** С какого подэтапа был выполнен retry (undefined — первичный запуск). */
  retriedFrom?: GenerationStage;
}
