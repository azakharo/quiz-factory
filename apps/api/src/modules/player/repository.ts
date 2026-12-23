/**
 * Drizzle-репозитории читающей модели плеера (Этап 11).
 *
 * Каталог собирается из двух выборок (темы + опросники) и группируется в
 * памяти: так переиспользуется существующее обоснование популярности темы и
 * не дублируются SQL-джойны read-side модуля `topics`.
 */

import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { questions, quizzes, type Quiz } from '../../db/schema.js';
import { getQuizById } from '../quizzes/repository.js';
import {
  getTopicById,
  listTopics,
  type TopicWithPopularity,
} from '../topics/discovery/repository.js';

export interface PlayerTopicWithQuizzes {
  topic: TopicWithPopularity;
  quizzes: Quiz[];
}

export interface QuizWithTopic {
  quiz: Quiz;
  topic: TopicWithPopularity;
}

/* ── Каталог ────────────────────────────────────────────────────────────── */

export interface PlayerCatalogRepository {
  /** Все темы с их опросниками; темы уже отсортированы по trend score. */
  listTopicsWithQuizzes(): Promise<PlayerTopicWithQuizzes[]>;
}

/* ── Контекст прохождения ───────────────────────────────────────────────── */

export interface PlayerQuizContextRepository {
  getQuizWithTopic(quizId: string): Promise<QuizWithTopic | null>;
  countQuestions(quizId: string): Promise<number>;
}

export const drizzlePlayerCatalogRepository: PlayerCatalogRepository = {
  async listTopicsWithQuizzes(): Promise<PlayerTopicWithQuizzes[]> {
    const [topicList, quizRows] = await Promise.all([
      listTopics(),
      db.select().from(quizzes).orderBy(quizzes.createdAt),
    ]);

    const quizzesByTopic = new Map<string, Quiz[]>();
    for (const quiz of quizRows) {
      const existing = quizzesByTopic.get(quiz.topicId);
      if (existing) {
        existing.push(quiz);
      } else {
        quizzesByTopic.set(quiz.topicId, [quiz]);
      }
    }

    return topicList.map((topic) => ({ topic, quizzes: quizzesByTopic.get(topic.id) ?? [] }));
  },
};

export const drizzlePlayerQuizContextRepository: PlayerQuizContextRepository = {
  async getQuizWithTopic(quizId) {
    const quiz = await getQuizById(quizId);
    if (!quiz) return null;

    const topic = await getTopicById(quiz.topicId);
    if (!topic) return null;

    return { quiz, topic };
  },

  async countQuestions(quizId) {
    const rows = await db
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.quizId, quizId));
    return rows.length;
  },
};
