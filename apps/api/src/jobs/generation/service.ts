/**
 * Сценарии запуска генерации для роутов (Этап 5).
 *
 * Вынесено из HTTP-модулей, чтобы запуск/retry не дублировались между
 * `topics` (POST/GET /topics/:id/quizzes) и `quizzes` (retry).
 */

import type { Quiz } from '../../db/schema.js';
import { enqueueGenerationJob } from './queue.js';
import {
  getQuizById,
  insertGeneratingQuizzes,
  markQuizRegenerating,
  markQuizRetrying,
} from '../../modules/quizzes/repository.js';
import { drizzleGenerationRepository } from './repository.js';

export type CreateQuizzesResult = { kind: 'ok'; quizzes: Quiz[] } | { kind: 'not_found' };

/**
 * Создаёт 5 опросников по теме и ставит 5 независимых джоб.
 *
 * Если постановка джобы упала (Redis недоступен), соответствующий опросник
 * переводится в `error`, остальные джобы не отменяются.
 */
export async function createQuizzesForTopic(topicId: string): Promise<CreateQuizzesResult> {
  const topic = await drizzleGenerationRepository.getTopic(topicId);
  if (!topic) return { kind: 'not_found' };

  const quizzes = await insertGeneratingQuizzes(topicId);

  const results = await Promise.allSettled(
    quizzes.map((quiz) => enqueueGenerationJob({ quizId: quiz.id, topicId, format: quiz.format })),
  );

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const quiz = quizzes[i];
    if (!quiz || !result || result.status !== 'rejected') continue;
    await drizzleGenerationRepository
      .failQuiz(quiz.id, 'fetching_context', 'Failed to enqueue generation job')
      .catch(() => undefined);
  }

  return { kind: 'ok', quizzes };
}

export type RetryQuizResult =
  | { kind: 'ok'; quiz: Quiz }
  | { kind: 'not_found' }
  | { kind: 'not_retryable'; message: string };

/**
 * Перезапускает упавшую джобу с `failed_stage` (ADR §3.2).
 * `is_verified`-вопросы не удаляются: их защищает реализация репозитория.
 */
export async function retryQuizGeneration(quizId: string): Promise<RetryQuizResult> {
  const quiz = await getQuizById(quizId);
  if (!quiz) return { kind: 'not_found' };
  if (quiz.status !== 'error' || !quiz.failedStage) {
    return { kind: 'not_retryable', message: 'Quiz is not in a retryable error state' };
  }

  await markQuizRetrying(quizId, quiz.failedStage);
  try {
    await enqueueGenerationJob({
      quizId,
      topicId: quiz.topicId,
      format: quiz.format,
      retryFromStage: quiz.failedStage,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await drizzleGenerationRepository.failQuiz(quizId, quiz.failedStage, message);
    throw err;
  }

  const updated = await getQuizById(quizId);
  return { kind: 'ok', quiz: updated ?? quiz };
}

export type RegenerateQuizResult =
  | { kind: 'ok'; quiz: Quiz }
  | { kind: 'not_found' }
  | { kind: 'busy'; message: string };

/**
 * Полная перегенерация опросника (Этап 6, PRD §4.5).
 *
 * Ставит новую джобу с флагом `regenerate`: LLM генерирует только недостающие
 * вопросы (за вычетом `is_verified`), а уже проверенные редактором вопросы
 * остаются нетронутыми (ADR §3.3).
 */
export async function regenerateQuiz(quizId: string): Promise<RegenerateQuizResult> {
  const quiz = await getQuizById(quizId);
  if (!quiz) return { kind: 'not_found' };
  if (quiz.status === 'generating') {
    return { kind: 'busy', message: 'Quiz is already being generated' };
  }

  await markQuizRegenerating(quizId);
  try {
    await enqueueGenerationJob({
      quizId,
      topicId: quiz.topicId,
      format: quiz.format,
      regenerate: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await drizzleGenerationRepository.failQuiz(quizId, 'fetching_context', message);
    throw err;
  }

  const updated = await getQuizById(quizId);
  return { kind: 'ok', quiz: updated ?? { ...quiz, status: 'generating' } };
}
