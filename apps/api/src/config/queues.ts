/**
 * Имена очередей BullMQ (ADR §3.2).
 *
 * Константы вынесены отдельно, чтобы модули генерации и воркеры
 * ссылались на один источник истины для имён очередей.
 */
export const QUEUE_NAMES = {
  quizGeneration: 'quiz-generation-queue',
} as const;

/**
 * Реестр активных очередей и воркеров приложения.
 *
 * Фактические инстансы живут в `jobs/generation/queue.ts` и
 * `jobs/generation/worker.ts` (lazy singleton, Этап 5) — именно они
 * закрываются при graceful-shutdown в `server.ts`. Этот реестр оставлен как
 * нейтральная точка расширения, если появятся дополнительные очереди.
 *
 * Типы намеренно описаны минимально (unknown): конкретные типы BullMQ
 * импортируются только в модулях jobs.
 */
export interface QueueRegistry {
  quizGeneration: unknown | null;
  workers: unknown[];
}

export const queueRegistry: QueueRegistry = {
  quizGeneration: null,
  workers: [],
};
