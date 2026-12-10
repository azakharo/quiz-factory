/**
 * LLM-уровень (Этап 4, OpenRouter/RouterAI) — единая точка импорта.
 *
 * Экспортирует клиент, промпт-билдеры, схемы, валидатор и транспорт.
 * BullMQ-воркеры (Этап 5) будут использовать `createLlmClient` +
 * `buildPrompt` + `validateLlmResponse` для подэтапа `llm_generating`.
 */

export {
  createLlmClient,
  LlmClientError,
  type LlmClient,
  type LlmClientDeps,
  type GenerateRequest,
  type GenerateResult,
} from './client.js';
export {
  buildPrompt,
  buildSystemPrompt,
  buildUserPrompt,
  type BuiltPrompt,
  type PromptBuildOptions,
} from './prompt-builders.js';
export {
  quizResponseSchema,
  QUIZ_RESPONSE_SCHEMA_NAME,
  MIN_QUESTIONS_PER_FORMAT,
  DEFAULT_MAX_QUESTION_LENGTH,
  DEFAULT_QUESTIONS_COUNT,
  FORMAT_TO_MECHANIC,
  type LlmOption,
  type LlmQuestion,
  type LlmQuizResponse,
  type SourceMaterialSlot,
  type ExistingVerifiedQuestion,
  type AdaptationProfileSlot,
} from './schemas.js';
export { validateLlmResponse, type ValidationResult } from './validator.js';
export {
  globalFetchPost,
  describeHttpError,
  type HttpPost,
  type HttpResponse,
  type ChatCompletionRequestBody,
} from './transport.js';
