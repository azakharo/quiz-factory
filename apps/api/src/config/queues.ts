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
 * На Этапе 2 структура зарезервирована: сами очереди создаются на Этапе 5
 * (зависимость `bullmq` добавляется там же). Здесь хранится ссылка на
 * инстансы для корректного graceful-shutdown.
 *
 * Типы намеренно описаны минимально (unknown), чтобы не тащить зависимость
 * `bullmq` раньше, чем она реально нужна.
 */
export interface QueueRegistry {
  quizGeneration: unknown | null;
  workers: unknown[];
}

export const queueRegistry: QueueRegistry = {
  quizGeneration: null,
  workers: [],
};
