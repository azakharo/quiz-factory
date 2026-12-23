import { describe, expect, it } from 'vitest';
import type { Quiz } from '../../db/schema.js';
import type { TopicWithPopularity } from '../topics/discovery/repository.js';
import {
  createPlayerCatalogService,
  createPlayerQuizContextService,
} from './service.js';
import type {
  PlayerCatalogRepository,
  PlayerQuizContextRepository,
} from './repository.js';

/** Юнит-тесты читающей модели плеера (Этап 11). PostgreSQL не нужен (DI). */

const TOPIC_HOT = '11111111-1111-4111-8111-111111111111';
const TOPIC_COLD = '22222222-2222-4222-8222-222222222222';
const QUIZ_READY = '33333333-3333-4333-8333-333333333333';

function makeTopic(id: string, trendScore: number): TopicWithPopularity {
  return {
    id,
    title: `Тема ${id}`,
    source: 'Хабр',
    upvotes: 10,
    comments: 5,
    postUrl: 'https://habr.com/ru/articles/1/',
    hoursAgo: 4,
    trendScore,
    imageUrl: null,
    discoveredAt: new Date('2026-12-10T03:00:00Z'),
    popularityExplanation: '',
  };
}

function makeQuiz(
  id: string,
  topicId: string,
  status: Quiz['status'],
  format: Quiz['format'] = 'fact_quiz',
): Quiz {
  return {
    id,
    topicId,
    format,
    mechanic: 'single_choice',
    status,
    generationStage: null,
    failedStage: null,
    errorMessage: null,
    createdAt: new Date('2026-12-10T03:10:00Z'),
    updatedAt: new Date('2026-12-10T03:10:00Z'),
  };
}

function catalogRepo(
  rows: Awaited<ReturnType<PlayerCatalogRepository['listTopicsWithQuizzes']>>,
): PlayerCatalogRepository {
  return { listTopicsWithQuizzes: async () => rows };
}

describe('player catalog', () => {
  it('оставляет только темы с готовыми опросниками и считает счётчики', async () => {
    const repo = catalogRepo([
      {
        topic: makeTopic(TOPIC_HOT, 24),
        quizzes: [
          makeQuiz('q1', TOPIC_HOT, 'ready'),
          makeQuiz('q2', TOPIC_HOT, 'ready', 'visual_guess'),
          makeQuiz('q3', TOPIC_HOT, 'draft', 'true_false'),
        ],
      },
      {
        topic: makeTopic(TOPIC_COLD, 4),
        quizzes: [makeQuiz('q4', TOPIC_COLD, 'draft')],
      },
    ]);

    const catalog = await createPlayerCatalogService(repo).getCatalog();

    expect(catalog.counts).toEqual({ topics: 1, readyQuizzes: 2 });
    expect(catalog.topics).toHaveLength(1);
    expect(catalog.topics[0]?.topic.id).toBe(TOPIC_HOT);
    // Все пять форматов остаются в ответе: плеер показывает слоты «Готовится».
    expect(catalog.topics[0]?.quizzes).toHaveLength(3);
    expect(catalog.topics[0]?.readyCount).toBe(2);
  });

  it('возвращает пустой каталог, если готовых опросников нет', async () => {
    const repo = catalogRepo([
      { topic: makeTopic(TOPIC_COLD, 4), quizzes: [makeQuiz('q4', TOPIC_COLD, 'in_review')] },
    ]);

    const catalog = await createPlayerCatalogService(repo).getCatalog();

    expect(catalog.counts).toEqual({ topics: 0, readyQuizzes: 0 });
    expect(catalog.topics).toEqual([]);
  });
});

function contextRepo(
  quiz: Quiz | null,
  topic: TopicWithPopularity | null,
  questionCount: number,
): PlayerQuizContextRepository {
  return {
    getQuizWithTopic: async () => (quiz && topic ? { quiz, topic } : null),
    countQuestions: async () => questionCount,
  };
}

describe('player quiz context', () => {
  it('разрешает игру для готового опросника с вопросами', async () => {
    const service = createPlayerQuizContextService(
      contextRepo(makeQuiz(QUIZ_READY, TOPIC_HOT, 'ready'), makeTopic(TOPIC_HOT, 24), 5),
    );

    const result = await service.getContext(QUIZ_READY);

    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.context.canPlay).toBe(true);
    expect(result.context.questionCount).toBe(5);
    expect(result.context.topic.id).toBe(TOPIC_HOT);
  });

  it('запрещает игру для черновика', async () => {
    const service = createPlayerQuizContextService(
      contextRepo(makeQuiz(QUIZ_READY, TOPIC_HOT, 'draft'), makeTopic(TOPIC_HOT, 24), 5),
    );

    const result = await service.getContext(QUIZ_READY);

    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.context.canPlay).toBe(false);
  });

  it('запрещает игру, если вопросов нет', async () => {
    const service = createPlayerQuizContextService(
      contextRepo(makeQuiz(QUIZ_READY, TOPIC_HOT, 'ready'), makeTopic(TOPIC_HOT, 24), 0),
    );

    const result = await service.getContext(QUIZ_READY);

    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.context.canPlay).toBe(false);
  });

  it('возвращает not_found для неизвестного опросника', async () => {
    const service = createPlayerQuizContextService(contextRepo(null, null, 0));

    await expect(service.getContext(QUIZ_READY)).resolves.toEqual({ kind: 'not_found' });
  });
});
