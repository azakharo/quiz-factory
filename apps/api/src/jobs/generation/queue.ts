/**
 * BullMQ-очередь `quiz-generation-queue` (Этап 5, ADR §3.2).
 *
 * Один опросник = одна независимая джоба. Сбой одной джобы не влияет на
 * остальные 4. Очередь создаётся лениво, чтобы импорт модуля в тестах не
 * открывал соединение с Redis.
 */

import { Queue } from 'bullmq';
import { env } from '../../config/env.js';
import { QUEUE_NAMES } from '../../config/queues.js';
import type { GenerationJobData } from './types.js';

/**
 * BullMQ создаёт собственные соединения из этих опций, не переиспользуя
 * общий `redis`-клиент (иначе blocking-команды воркера могли бы занять его).
 * `maxRetriesPerRequest: null` обязателен для BullMQ.
 */
const QUEUE_CONNECTION = { url: env.redisUrl, maxRetriesPerRequest: null } as const;

let queue: Queue<GenerationJobData> | null = null;

/** Возвращает singleton-очередь генерации. */
export function getGenerationQueue(): Queue<GenerationJobData> {
  if (!queue) {
    queue = new Queue<GenerationJobData>(QUEUE_NAMES.quizGeneration, {
      connection: QUEUE_CONNECTION,
      defaultJobOptions: {
        // Ретраи на уровне BullMQ не нужны: пайплайн сам фиксирует failed_stage,
        // а повтор запускается явно через POST /quizzes/:id/retry.
        attempts: 1,
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
  }
  return queue;
}

/** Ставит джобу генерации одного формата. */
export async function enqueueGenerationJob(data: GenerationJobData): Promise<void> {
  const name = data.regenerate
    ? `regenerate:${data.format}`
    : data.retryFromStage
      ? `generate:${data.format}:retry:${data.retryFromStage}`
      : `generate:${data.format}`;
  await getGenerationQueue().add(name, data);
}

/** Закрывает очередь при graceful shutdown. */
export async function closeGenerationQueue(): Promise<void> {
  if (!queue) return;
  const current = queue;
  queue = null;
  await current.close();
}
