/**
 * Читающая модель плеера игрока (Этап 11).
 *
 * Плееру нужны не «все опросники», а играбельный срез: темы, у которых есть
 * хотя бы один опросник в статусе `ready`, их пять форматов и счётчики.
 * Правило «что видит игрок» живёт здесь, а не в компонентах: фронтенд не
 * должен сам решать, что считается играбельным (PRD §4.3).
 *
 * Сервисы зависят от абстрактных репозиториев и покрыты юнит-тестами без БД.
 */

import type { Quiz } from '../../db/schema.js';
import type { TopicWithPopularity } from '../topics/discovery/repository.js';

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

export interface PlayerCatalogTopic extends PlayerTopicWithQuizzes {
  readyCount: number;
}

export interface PlayerCatalog {
  counts: {
    topics: number;
    readyQuizzes: number;
  };
  topics: PlayerCatalogTopic[];
}

export interface PlayerCatalogService {
  getCatalog(): Promise<PlayerCatalog>;
}

export function createPlayerCatalogService(repo: PlayerCatalogRepository): PlayerCatalogService {
  return {
    async getCatalog() {
      const rows = await repo.listTopicsWithQuizzes();

      const topics = rows
        .map((row) => ({
          ...row,
          readyCount: row.quizzes.filter((quiz) => quiz.status === 'ready').length,
        }))
        .filter((row) => row.readyCount > 0);

      return {
        counts: {
          topics: topics.length,
          readyQuizzes: topics.reduce((sum, row) => sum + row.readyCount, 0),
        },
        topics,
      };
    },
  };
}

/* ── Контекст прохождения ───────────────────────────────────────────────── */

export interface PlayerQuizContextRepository {
  getQuizWithTopic(quizId: string): Promise<QuizWithTopic | null>;
  countQuestions(quizId: string): Promise<number>;
}

export interface PlayerQuizContext extends QuizWithTopic {
  questionCount: number;
  /** Право на игру: статус `ready` и хотя бы один вопрос. */
  canPlay: boolean;
}

export type GetPlayerQuizContextResult =
  | { kind: 'ok'; context: PlayerQuizContext }
  | { kind: 'not_found' };

export interface PlayerQuizContextService {
  getContext(quizId: string): Promise<GetPlayerQuizContextResult>;
}

export function createPlayerQuizContextService(
  repo: PlayerQuizContextRepository,
): PlayerQuizContextService {
  return {
    async getContext(quizId) {
      const row = await repo.getQuizWithTopic(quizId);
      if (!row) return { kind: 'not_found' };

      const questionCount = await repo.countQuestions(quizId);

      return {
        kind: 'ok',
        context: {
          ...row,
          questionCount,
          canPlay: row.quiz.status === 'ready' && questionCount > 0,
        },
      };
    },
  };
}
