/**
 * Drizzle-репозиторий вопросов (Этап 6).
 *
 * Правки редактора читаются из БД при каждом запросе — кэша на уровне
 * вопросов нет, поэтому изменения сразу применяются к следующим прохождениям
 * (PRD §4.5, критерий приёмки 5).
 */

import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  questions,
  quizzes,
  type Difficulty,
  type Question,
  type QuizMechanic,
} from '../../db/schema.js';

/** Изменяемые поля вопроса. */
export interface QuestionUpdatePatch {
  text?: string;
  options?: string[];
  correctOption?: number | null;
  explanation?: string | null;
  mediaUrl?: string | null;
  difficulty?: Difficulty;
  archetypeWeights?: Record<string, number>[] | null;
  isVerified?: boolean;
}

/** Вопрос вместе с механикой своего опросника (для валидации правок). */
export interface QuestionWithMechanic {
  question: Question;
  mechanic: QuizMechanic;
}

/** Абстракция хранилища — подменяется in-memory фейком в тестах. */
export interface QuestionsRepository {
  getQuestionWithMechanic(id: string): Promise<QuestionWithMechanic | null>;
  /** Все вопросы опросника в порядке создания — содержимое редактора студии. */
  listQuestionsByQuiz(quizId: string): Promise<Question[]>;
  updateQuestion(id: string, patch: QuestionUpdatePatch): Promise<Question | null>;
  verifyQuestion(id: string): Promise<Question | null>;
}

/** Реализация `QuestionsRepository` поверх PostgreSQL/Drizzle. */
export const drizzleQuestionsRepository: QuestionsRepository = {
  async getQuestionWithMechanic(id) {
    const rows = await db
      .select({ question: questions, mechanic: quizzes.mechanic })
      .from(questions)
      .innerJoin(quizzes, eq(questions.quizId, quizzes.id))
      .where(eq(questions.id, id))
      .limit(1);
    return rows[0] ?? null;
  },

  async listQuestionsByQuiz(quizId) {
    return db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.createdAt), asc(questions.id));
  },

  async updateQuestion(id, patch) {
    const rows = await db
      .update(questions)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(questions.id, id))
      .returning();
    return rows[0] ?? null;
  },

  async verifyQuestion(id) {
    const rows = await db
      .update(questions)
      .set({ isVerified: true, updatedAt: new Date() })
      .where(eq(questions.id, id))
      .returning();
    return rows[0] ?? null;
  },
};
