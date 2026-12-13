/**
 * Drizzle-реализация хранилища пайплайна генерации (Этап 5).
 *
 * Отдельно от read-side `topics/discovery/repository.ts`: здесь write-side
 * операции над `quizzes`/`questions`, нужные BullMQ-воркеру и роутам
 * запуска/retry/поллинга.
 */

import { and, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  FORMAT_TO_MECHANIC,
  type AdaptationProfileSlot,
  type ExistingVerifiedQuestion,
  type SourceMaterialSlot,
} from '../../llm/index.js';
import {
  adaptationProfiles,
  questions,
  quizzes,
  sourceMaterials,
  topics,
  type GenerationStage,
  type NewQuestion,
  type Quiz,
  type QuizFormat,
  type QuizStatus,
} from '../../db/schema.js';
import type { GenerationRepository, QuestionMediaRef, TopicRef } from './types.js';

/** Реализация `GenerationRepository` поверх PostgreSQL/Drizzle. */
export const drizzleGenerationRepository: GenerationRepository = {
  async getTopic(topicId: string): Promise<TopicRef | null> {
    const rows = await db
      .select({ id: topics.id, title: topics.title })
      .from(topics)
      .where(eq(topics.id, topicId))
      .limit(1);
    return rows[0] ?? null;
  },

  async listMaterials(topicId: string): Promise<SourceMaterialSlot[]> {
    const rows = await db
      .select()
      .from(sourceMaterials)
      .where(eq(sourceMaterials.topicId, topicId))
      .orderBy(sourceMaterials.createdAt);
    return rows.map((m) => ({
      id: m.id,
      kind: m.kind,
      content: m.content,
      sourceUrl: m.sourceUrl,
      imageUrl: m.imageUrl,
      license: m.license,
    }));
  },

  async listVerifiedQuestions(quizId: string): Promise<ExistingVerifiedQuestion[]> {
    const rows = await db
      .select()
      .from(questions)
      .where(and(eq(questions.quizId, quizId), eq(questions.isVerified, true)));
    return rows.map((q) => ({
      text: q.text,
      options: q.options,
      correctOption: q.correctOption,
      archetypeWeights: q.archetypeWeights,
      difficulty: q.difficulty,
    }));
  },

  async getActiveAdaptationProfile(): Promise<AdaptationProfileSlot | null> {
    const rows = await db
      .select({
        preferredDifficulty: adaptationProfiles.preferredDifficulty,
        maxQuestionLength: adaptationProfiles.maxQuestionLength,
        toneStyle: adaptationProfiles.toneStyle,
        customInstruction: adaptationProfiles.customInstruction,
      })
      .from(adaptationProfiles)
      .where(eq(adaptationProfiles.isActive, true))
      .limit(1);
    return rows[0] ?? null;
  },

  async setStage(quizId: string, stage: GenerationStage): Promise<void> {
    await db
      .update(quizzes)
      .set({ generationStage: stage, updatedAt: new Date() })
      .where(eq(quizzes.id, quizId));
  },

  async replaceUnverifiedQuestions(quizId: string, items: NewQuestion[]): Promise<void> {
    await db.transaction(async (tx) => {
      // Удаляем только неверифицированные вопросы: правки редактора защищены.
      await tx
        .delete(questions)
        .where(and(eq(questions.quizId, quizId), eq(questions.isVerified, false)));
      if (items.length > 0) {
        await tx.insert(questions).values(items);
      }
    });
  },

  async listUnverifiedMediaQuestions(quizId: string): Promise<QuestionMediaRef[]> {
    return db
      .select({ id: questions.id, mediaUrl: questions.mediaUrl })
      .from(questions)
      .where(and(eq(questions.quizId, quizId), eq(questions.isVerified, false)))
      .orderBy(questions.createdAt, questions.id);
  },

  async updateQuestionMedia(questionId: string, mediaUrl: string | null): Promise<void> {
    await db
      .update(questions)
      .set({ mediaUrl, updatedAt: new Date() })
      .where(eq(questions.id, questionId));
  },

  async finalizeQuiz(quizId: string): Promise<void> {
    await db
      .update(quizzes)
      .set({
        status: 'draft',
        generationStage: null,
        failedStage: null,
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(eq(quizzes.id, quizId));
  },

  async failQuiz(quizId: string, stage: GenerationStage, message: string): Promise<void> {
    await db
      .update(quizzes)
      .set({
        status: 'error',
        failedStage: stage,
        errorMessage: message,
        updatedAt: new Date(),
      })
      .where(eq(quizzes.id, quizId));
  },
};

// ──────────────────────────────────────────────────────────────────────────
// Операции над опросниками для роутов запуска/поллинга/retry.
// ──────────────────────────────────────────────────────────────────────────

/** Все 5 форматов — по одному опроснику на формат (ADR §3.2). */
export const ALL_QUIZ_FORMATS: readonly QuizFormat[] = [
  'fact_quiz',
  'visual_guess',
  'true_false',
  'deep_lore',
  'archetype_test',
] as const;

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
