/**
 * Обзор завершённой попытки (Этап 11, PRD §4.3).
 *
 * Экран результата нужен плееру целиком: сама попытка, опросник, тема,
 * тексты вопросов для разбора и соседние готовые опросники темы для блока
 * «Ещё по теме». Собирать это пятью запросами с клиента — лишние раунд-трипы
 * и риск рассинхронизации.
 *
 * Правильные ответы (`correctOption`) отдаются только когда попытка уже
 * завершена: незавершённая возвращает `in_progress`, и сервер не раскрывает
 * ответы раньше времени.
 */

import type { Question, Quiz, QuizAttempt } from '../../db/schema.js';
import { getQuizById, listQuizzesByTopic } from '../../jobs/generation/repository.js';
import { getTopicById, type TopicWithPopularity } from '../topics/discovery/repository.js';
import { drizzleQuestionsRepository } from '../questions/repository.js';
import { drizzleAttemptsRepository } from './repository.js';

export interface AttemptReviewRepository {
  getAttempt(attemptId: string): Promise<QuizAttempt | null>;
  getQuiz(quizId: string): Promise<Quiz | null>;
  getTopic(topicId: string): Promise<TopicWithPopularity | null>;
  listQuestions(quizId: string): Promise<Question[]>;
  listQuizzesByTopic(topicId: string): Promise<Quiz[]>;
}

export interface AttemptReview {
  attempt: QuizAttempt;
  quiz: Quiz;
  topic: TopicWithPopularity;
  questions: Question[];
  relatedQuizzes: Quiz[];
}

export type GetAttemptReviewResult =
  | { kind: 'ok'; review: AttemptReview }
  | { kind: 'not_found' }
  | { kind: 'in_progress' };

export interface AttemptReviewService {
  getReview(attemptId: string): Promise<GetAttemptReviewResult>;
}

export function createAttemptReviewService(repo: AttemptReviewRepository): AttemptReviewService {
  return {
    async getReview(attemptId) {
      const attempt = await repo.getAttempt(attemptId);
      if (!attempt) return { kind: 'not_found' };

      // Незавершённая попытка не раскрывает правильные ответы.
      if (attempt.result === 'in_progress') return { kind: 'in_progress' };

      const quiz = await repo.getQuiz(attempt.quizId);
      if (!quiz) return { kind: 'not_found' };

      const topic = await repo.getTopic(quiz.topicId);
      if (!topic) return { kind: 'not_found' };

      const [questions, topicQuizzes] = await Promise.all([
        repo.listQuestions(quiz.id),
        repo.listQuizzesByTopic(quiz.topicId),
      ]);

      return {
        kind: 'ok',
        review: {
          attempt,
          quiz,
          topic,
          questions,
          relatedQuizzes: topicQuizzes.filter((item) => item.status === 'ready'),
        },
      };
    },
  };
}

/** Сборка обзора из существующих read-функций без дублирования SQL. */
export const drizzleAttemptReviewRepository: AttemptReviewRepository = {
  getAttempt: (attemptId) => drizzleAttemptsRepository.getAttempt(attemptId),
  getQuiz: (quizId) => getQuizById(quizId),
  getTopic: (topicId) => getTopicById(topicId),
  listQuestions: (quizId) => drizzleQuestionsRepository.listQuestionsByQuiz(quizId),
  listQuizzesByTopic: (topicId) => listQuizzesByTopic(topicId),
};
