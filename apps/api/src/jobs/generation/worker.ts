/**
 * BullMQ-воркер генерации опросников (Этап 5, ADR §3.2).
 *
 * Запускается из `bootstrap()` (server.ts). Обработчик одной джобы —
 * `runGenerationPipeline`, который проходит 4 подэтапа и фиксирует
 * прогресс/ошибку в БД. Зависимости подменяемы для тестов/DI.
 */

import { Worker } from 'bullmq';
import { env } from '../../config/env.js';
import { QUEUE_NAMES } from '../../config/queues.js';
import { createLlmClient, type LlmClient } from '../../llm/index.js';
import { createMediaValidator } from './media-validator.js';
import { runGenerationPipeline } from './pipeline.js';
import { drizzleGenerationRepository } from './repository.js';
import type {
  GenerationJobData,
  GenerationLogger,
  GenerationRepository,
  MediaValidator,
} from './types.js';

let worker: Worker<GenerationJobData> | null = null;

/** Опции запуска воркера (все зависимости переопределяемы в тестах). */
export interface StartGenerationWorkerOptions {
  repo?: GenerationRepository;
  llm?: LlmClient;
  mediaValidator?: MediaValidator;
  logger?: GenerationLogger;
  concurrency?: number;
}

/** Создаёт и запускает singleton-воркер. Повторный вызов возвращает тот же инстанс. */
export function startGenerationWorker(
  opts: StartGenerationWorkerOptions = {},
): Worker<GenerationJobData> {
  if (worker) return worker;

  const repo = opts.repo ?? drizzleGenerationRepository;
  const llm = opts.llm ?? createLlmClient();
  const mediaValidator = opts.mediaValidator ?? createMediaValidator();
  const logger = opts.logger;

  worker = new Worker<GenerationJobData>(
    QUEUE_NAMES.quizGeneration,
    async (job) => {
      logger?.info({ jobId: job.id, quizId: job.data.quizId }, 'Processing quiz generation job');
      return runGenerationPipeline({ repo, llm, mediaValidator, logger }, job.data);
    },
    {
      // Собственное соединение BullMQ (blocking-команды не мешают общему клиенту).
      connection: { url: env.redisUrl, maxRetriesPerRequest: null },
      concurrency: opts.concurrency ?? 2,
    },
  );

  worker.on('failed', (job, err) => {
    logger?.error({ jobId: job?.id, quizId: job?.data.quizId, err }, 'Quiz generation job failed');
  });
  worker.on('error', (err) => {
    logger?.error({ err }, 'Quiz generation worker error');
  });

  return worker;
}

/** Останавливает воркер при graceful shutdown. */
export async function closeGenerationWorker(): Promise<void> {
  if (!worker) return;
  const current = worker;
  worker = null;
  await current.close();
}
