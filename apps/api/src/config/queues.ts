/**
 * Имена очередей BullMQ (ADR §3.2).
 *
 * Константы вынесены отдельно, чтобы модули генерации и воркеры
 * ссылались на один источник истины для имён очередей.
 */
export const QUEUE_NAMES = {
  quizGeneration: 'quiz-generation-queue',
} as const;
