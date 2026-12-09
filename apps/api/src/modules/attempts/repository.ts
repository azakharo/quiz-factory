/**
 * Drizzle-репозиторий прохождений (Этап 7).
 *
 * Состояние попытки целиком хранится в `quiz_attempts`: ответы, счёт,
 * траектория сложности и итог. Отдельных колонок под «текущий вопрос» нет —
 * прогресс выводится из массива `answers` (см. `service.ts`).
 */

import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  questions,
  quizzes,
  quizAttempts,
  type NewQuizAttempt,
  type Question,
  type Quiz,
  type QuizAttempt,
} from '../../db/schema.js';

/** Абстракция хранилища — подменяется in-memory фейком в тестах. */
export interface AttemptsRepository {
  getQuiz(quizId: string): Promise<Quiz | null>;
  listQuestions(quizId: string): Promise<Question[]>;
  createAttempt(input: NewQuizAttempt): Promise<QuizAttempt>;
  getAttempt(attemptId: string): Promise<QuizAttempt | null>;
  updateAttempt(
    attemptId: string,
    patch: Pick<QuizAttempt, 'answers' | 'score' | 'difficultyTrace' | 'result'>,
  ): Promise<QuizAttempt | null>;
}

/** Реализация `AttemptsRepository` поверх PostgreSQL/Drizzle. */
export const drizzleAttemptsRepository: AttemptsRepository = {
  async getQuiz(quizId) {
    const rows = await db.select().from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
    return rows[0] ?? null;
  },

  async listQuestions(quizId) {
    return db.select().from(questions).where(eq(questions.quizId, quizId));
  },

  async createAttempt(input) {
    const rows = await db.insert(quizAttempts).values(input).returning();
    const attempt = rows[0];
    if (!attempt) throw new Error('Failed to create quiz attempt');
    return attempt;
  },

  async getAttempt(attemptId) {
    const rows = await db
      .select()
      .from(quizAttempts)
      .where(eq(quizAttempts.id, attemptId))
      .limit(1);
    return rows[0] ?? null;
  },

  async updateAttempt(attemptId, patch) {
    const rows = await db
      .update(quizAttempts)
      .set(patch)
      .where(eq(quizAttempts.id, attemptId))
      .returning();
    return rows[0] ?? null;
  },
};
