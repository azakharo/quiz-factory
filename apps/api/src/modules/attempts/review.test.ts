import { describe, expect, it } from 'vitest';
import type { Question, Quiz, QuizAttempt } from '../../db/schema.js';
import type { TopicWithPopularity } from '../topics/discovery/repository.js';
import { createAttemptReviewService, type AttemptReviewRepository } from './review.js';

/** Юнит-тесты обзора попытки (Этап 11). */

const ATTEMPT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const QUIZ_ID = '11111111-1111-4111-8111-111111111111';
const TOPIC_ID = '22222222-2222-4222-8222-222222222222';

const completedResult = JSON.stringify({ type: 'score', correct: 4, total: 5, percentage: 80 });

function makeAttempt(result: string): QuizAttempt {
  return {
    id: ATTEMPT_ID,
    quizId: QUIZ_ID,
    answers: [],
    score: 4,
    difficultyTrace: [],
    result,
    createdAt: new Date('2026-12-10T07:12:00Z'),
  };
}

function makeQuiz(id: string, status: Quiz['status']): Quiz {
  return {
    id,
    topicId: TOPIC_ID,
    format: 'visual_guess',
    mechanic: 'media_guess',
    status,
    generationStage: null,
    failedStage: null,
    errorMessage: null,
    createdAt: new Date('2026-12-10T03:10:00Z'),
    updatedAt: new Date('2026-12-10T03:10:00Z'),
  };
}

function makeTopic(): TopicWithPopularity {
  return {
    id: TOPIC_ID,
    title: 'Hetzner открыт, но молчит на SNI google.com',
    source: 'Сети',
    upvotes: 47,
    comments: 120,
    postUrl: 'https://habr.com/ru/articles/1117596/',
    hoursAgo: 16,
    trendScore: 13,
    imageUrl: null,
    discoveredAt: new Date('2026-12-10T00:00:00Z'),
    popularityExplanation: '',
  };
}

function makeQuestion(): Question {
  return {
    id: '00000001-0000-4000-8000-000000000001',
    quizId: QUIZ_ID,
    text: 'Для какого домена сервер ответил на запрос?',
    options: ['example.com', 'google.com'],
    correctOption: 0,
    archetypeWeights: null,
    difficulty: 'medium',
    mediaUrl: null,
    explanation: 'Ответ приходил только для example.com.',
    sourceMaterialId: null,
    sourceQuote: null,
    sourceDeeplink: null,
    isVerified: true,
    createdAt: new Date('2026-12-10T03:20:00Z'),
    updatedAt: new Date('2026-12-10T03:20:00Z'),
  };
}

function makeRepo(overrides: Partial<AttemptReviewRepository>): AttemptReviewRepository {
  return {
    getAttempt: async () => makeAttempt(completedResult),
    getQuiz: async () => makeQuiz(QUIZ_ID, 'ready'),
    getTopic: async () => makeTopic(),
    listQuestions: async () => [makeQuestion()],
    listQuizzesByTopic: async () => [
      makeQuiz(QUIZ_ID, 'ready'),
      makeQuiz('44444444-4444-4444-8444-444444444444', 'ready'),
      makeQuiz('55555555-5555-4555-8555-555555555555', 'draft'),
    ],
    ...overrides,
  };
}

describe('attempt review', () => {
  it('не раскрывает вопросы незавершённой попытки', async () => {
    const service = createAttemptReviewService(
      makeRepo({ getAttempt: async () => makeAttempt('in_progress') }),
    );

    await expect(service.getReview(ATTEMPT_ID)).resolves.toEqual({ kind: 'in_progress' });
  });

  it('собирает обзор завершённой попытки и только готовых соседей', async () => {
    const service = createAttemptReviewService(makeRepo({}));

    const result = await service.getReview(ATTEMPT_ID);

    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.review.quiz.id).toBe(QUIZ_ID);
    expect(result.review.questions).toHaveLength(1);
    expect(result.review.relatedQuizzes.map((quiz) => quiz.status)).toEqual(['ready', 'ready']);
  });

  it('возвращает not_found для неизвестной попытки', async () => {
    const service = createAttemptReviewService(makeRepo({ getAttempt: async () => null }));

    await expect(service.getReview(ATTEMPT_ID)).resolves.toEqual({ kind: 'not_found' });
  });

  it('возвращает not_found, если опросник попытки исчез', async () => {
    const service = createAttemptReviewService(makeRepo({ getQuiz: async () => null }));

    await expect(service.getReview(ATTEMPT_ID)).resolves.toEqual({ kind: 'not_found' });
  });
});
