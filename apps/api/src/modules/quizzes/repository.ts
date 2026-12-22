/**
 * Drizzle-репозиторий опросников (владелец таблицы `quizzes`).
 *
 * Read/write операции над `quizzes`, нужные роутам `topics`/`quizzes`,
 * пайплайну генерации и плееру.
 */

import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  quizzes,
  quizFormatEnum,
  type GenerationStage,
  type Quiz,
  type QuizFormat,
  type QuizStatus,
} from '../../db/schema.js';
import { FORMAT_TO_MECHANIC } from '../../llm/index.js';

/** Все 5 форматов — по одному опроснику на формат (ADR §3.2). */
export const ALL_QUIZ_FORMATS: readonly QuizFormat[] = quizFormatEnum.enumValues;

/** Создаёт 5 записей `quizzes` со статусом `generating`. */
export async function insertGeneratingQuizzes(topicId: string): Promise<Quiz[]> {
  const values = ALL_QUIZ_FORMATS.map((format) => ({
    topicId,
    format,
    mechanic: FORMAT_TO_MECHANIC[format],
    status: 'generating' as const,
  }));
  return db.insert(quizzes).values(values).returning();
}

/** Опросники темы для поллинга (в порядке создания). */
export async function listQuizzesByTopic(topicId: string): Promise<Quiz[]> {
  return db.select().from(quizzes).where(eq(quizzes.topicId, topicId)).orderBy(quizzes.createdAt);
}

/** Один опросник по id. */
export async function getQuizById(quizId: string): Promise<Quiz | null> {
  const rows = await db.select().from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
  return rows[0] ?? null;
}

/** Переводит опросник в `generating` и выставляет stage для retry. */
export async function markQuizRetrying(quizId: string, stage: GenerationStage): Promise<void> {
  await db
    .update(quizzes)
    .set({
      status: 'generating',
      generationStage: stage,
      failedStage: null,
      errorMessage: null,
      updatedAt: new Date(),
    })
    .where(eq(quizzes.id, quizId));
}

/**
 * Переводит опросник в `generating` для полной перегенерации (Этап 6).
 * `is_verified`-вопросы при этом не удаляются — их защищает пайплайн.
 */
export async function markQuizRegenerating(quizId: string): Promise<void> {
  await db
    .update(quizzes)
    .set({
      status: 'generating',
      generationStage: 'fetching_context',
      failedStage: null,
      errorMessage: null,
      updatedAt: new Date(),
    })
    .where(eq(quizzes.id, quizId));
}

/** Меняет статус опросника в рамках жизненного цикла (Этап 6). */
export async function updateQuizStatus(quizId: string, status: QuizStatus): Promise<Quiz | null> {
  const rows = await db
    .update(quizzes)
    .set({ status, updatedAt: new Date() })
    .where(eq(quizzes.id, quizId))
    .returning();
  return rows[0] ?? null;
}
