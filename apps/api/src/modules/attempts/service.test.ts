import { describe, it, expect } from 'vitest';
import type {
  Difficulty,
  NewQuizAttempt,
  Question,
  Quiz,
  QuizAttempt,
  QuizMechanic,
} from '../../db/schema.js';
import type { AttemptsRepository } from './repository.js';
import { createAttemptsService, parseAttemptResult } from './service.js';

/** Юнит-тесты прохождений и адаптации (Этап 7). PostgreSQL не нужен (DI). */

const QUIZ_ID = '11111111-1111-4111-8111-111111111111';
const ATTEMPT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const QUESTION_IDS = {
  easy1: '00000001-0000-4000-8000-000000000001',
  easy2: '00000002-0000-4000-8000-000000000002',
  easy3: '00000003-0000-4000-8000-000000000003',
  medium1: '00000004-0000-4000-8000-000000000004',
  hard1: '00000005-0000-4000-8000-000000000005',
};

function makeQuestion(
  id: string,
  difficulty: Difficulty,
  overrides: Partial<Question> = {},
  order = 0,
): Question {
  return {
    id,
    quizId: QUIZ_ID,
    text: `Вопрос ${id}`,
    options: ['A', 'B', 'C'],
    correctOption: 0,
    archetypeWeights: null,
    difficulty,
    mediaUrl: null,
    explanation: 'Потому что.',
    sourceMaterialId: null,
    sourceQuote: null,
    sourceDeeplink: null,
    isVerified: false,
    createdAt: new Date(2026, 0, 1, 0, 0, order),
    updatedAt: new Date(2026, 0, 1, 0, 0, order),
    ...overrides,
  };
}

function makeQuiz(mechanic: QuizMechanic): Quiz {
  return {
    id: QUIZ_ID,
    topicId: '22222222-2222-4222-8222-222222222222',
    format: mechanic === 'personality_match' ? 'archetype_test' : 'fact_quiz',
    mechanic,
    status: 'ready',
    generationStage: null,
    failedStage: null,
    errorMessage: null,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
  };
}

/** In-memory реализация `AttemptsRepository`. */
class FakeRepository implements AttemptsRepository {
  private readonly quiz: Quiz | null;
  private readonly questions: Question[];
  private readonly attempts = new Map<string, QuizAttempt>();
  private attemptsCreated = 0;

  constructor(quiz: Quiz | null, questions: Question[]) {
    this.quiz = quiz;
    this.questions = questions;
  }

  async getQuiz(): Promise<Quiz | null> {
    return this.quiz;
  }

  async listQuestions(): Promise<Question[]> {
    return this.questions;
  }

  async createAttempt(input: NewQuizAttempt): Promise<QuizAttempt> {
    const attempt: QuizAttempt = {
      id:
        this.attemptsCreated === 0
          ? ATTEMPT_ID
          : `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${this.attemptsCreated}`,
      createdAt: new Date(2026, 0, 2),
      ...input,
    } as QuizAttempt;
    this.attemptsCreated += 1;
    this.attempts.set(attempt.id, attempt);
    return attempt;
  }

  async getAttempt(attemptId: string): Promise<QuizAttempt | null> {
    return this.attempts.get(attemptId) ?? null;
  }

  async updateAttempt(
    attemptId: string,
    patch: Pick<QuizAttempt, 'answers' | 'score' | 'difficultyTrace' | 'result'>,
  ): Promise<QuizAttempt | null> {
    const existing = this.attempts.get(attemptId);
    if (!existing) return null;
    const updated: QuizAttempt = { ...existing, ...patch };
    this.attempts.set(attemptId, updated);
    return updated;
  }
}

describe('attempts service — single_choice и streak-адаптация', () => {
  function setup() {
    const questions = [
      makeQuestion(QUESTION_IDS.easy1, 'easy', {}, 1),
      makeQuestion(QUESTION_IDS.easy2, 'easy', {}, 2),
      makeQuestion(QUESTION_IDS.medium1, 'medium', {}, 3),
      makeQuestion(QUESTION_IDS.easy3, 'easy', {}, 4),
      makeQuestion(QUESTION_IDS.hard1, 'hard', {}, 5),
    ];
    const repo = new FakeRepository(makeQuiz('single_choice'), questions);
    const service = createAttemptsService(repo);
    return { repo, service };
  }

  it('стартует прохождение с вопросами, упорядоченными по возрастанию сложности', async () => {
    const { service } = setup();
    const result = await service.startAttempt(QUIZ_ID);

    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.questions.map((q) => q.difficulty)).toEqual([
      'easy',
      'easy',
      'easy',
      'medium',
      'hard',
    ]);
    expect(result.attempt.result).toBe('in_progress');
    expect(result.attempt.score).toBe(0);
  });

  it('не стартует прохождение, пока опросник не готов', async () => {
    const quiz: Quiz = { ...makeQuiz('single_choice'), status: 'draft' };
    const repo = new FakeRepository(quiz, [makeQuestion(QUESTION_IDS.easy1, 'easy')]);
    const service = createAttemptsService(repo);

    const result = await service.startAttempt(QUIZ_ID);

    expect(result.kind).toBe('quiz_not_ready');
  });

  it('streak >= 2 повышает сложность, ошибка — понижает', async () => {
    const { service } = setup();
    const started = await service.startAttempt(QUIZ_ID);
    if (started.kind !== 'ok') throw new Error('start failed');
    const attemptId = started.attempt.id;

    const first = await service.submitAnswer(attemptId, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 0,
    });
    expect(first.kind).toBe('ok');
    if (first.kind !== 'ok') return;
    expect(first.feedback.isCorrect).toBe(true);
    expect(first.feedback.streak).toBe(1);
    expect(first.feedback.nextQuestion?.difficulty).toBe('easy');

    const second = await service.submitAnswer(attemptId, {
      questionId: QUESTION_IDS.easy2,
      selectedOption: 0,
    });
    if (second.kind !== 'ok') throw new Error('second failed');
    expect(second.feedback.streak).toBe(2);
    expect(second.feedback.nextQuestion?.difficulty).toBe('medium');

    const third = await service.submitAnswer(attemptId, {
      questionId: QUESTION_IDS.medium1,
      selectedOption: 1,
    });
    if (third.kind !== 'ok') throw new Error('third failed');
    expect(third.feedback.isCorrect).toBe(false);
    expect(third.feedback.streak).toBe(0);
    expect(third.feedback.nextQuestion?.difficulty).toBe('easy');

    const detail = await service.getAttempt(attemptId);
    if (detail.kind !== 'ok') throw new Error('detail failed');
    expect(detail.attempt.difficultyTrace).toEqual([
      { questionId: QUESTION_IDS.easy1, difficulty: 'easy', isCorrect: true, streak: 1 },
      { questionId: QUESTION_IDS.easy2, difficulty: 'easy', isCorrect: true, streak: 2 },
      { questionId: QUESTION_IDS.medium1, difficulty: 'medium', isCorrect: false, streak: 0 },
    ]);
  });

  it('считает результат как сумму баллов за правильные ответы', async () => {
    const questions = [
      makeQuestion(QUESTION_IDS.easy1, 'easy', {}, 1),
      makeQuestion(QUESTION_IDS.easy2, 'easy', {}, 2),
    ];
    const repo = new FakeRepository(makeQuiz('single_choice'), questions);
    const service = createAttemptsService(repo);
    const started = await service.startAttempt(QUIZ_ID);
    if (started.kind !== 'ok') throw new Error('start failed');

    await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 0,
    });
    const second = await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.easy2,
      selectedOption: 1,
    });
    if (second.kind !== 'ok') throw new Error('second failed');

    expect(second.feedback.score).toBe(1);
    expect(second.feedback.result).toEqual({
      type: 'score',
      correct: 1,
      total: 2,
      percentage: 50,
    });
  });

  it('нельзя ответить на вопрос дважды или вне диапазона', async () => {
    const { service } = setup();
    const started = await service.startAttempt(QUIZ_ID);
    if (started.kind !== 'ok') throw new Error('start failed');
    const attemptId = started.attempt.id;

    const bad = await service.submitAnswer(attemptId, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 99,
    });
    expect(bad.kind).toBe('invalid');

    await service.submitAnswer(attemptId, { questionId: QUESTION_IDS.easy1, selectedOption: 0 });
    const duplicate = await service.submitAnswer(attemptId, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 0,
    });
    expect(duplicate.kind).toBe('invalid');
  });

  it('после завершения попытки ответ отклоняется', async () => {
    const question = makeQuestion(QUESTION_IDS.easy1, 'easy');
    const repo = new FakeRepository(makeQuiz('single_choice'), [question]);
    const service = createAttemptsService(repo);
    const started = await service.startAttempt(QUIZ_ID);
    if (started.kind !== 'ok') throw new Error('start failed');

    const answer = await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 0,
    });
    if (answer.kind !== 'ok') throw new Error('answer failed');
    expect(answer.feedback.completed).toBe(true);
    expect(answer.feedback.result).toEqual({
      type: 'score',
      correct: 1,
      total: 1,
      percentage: 100,
    });

    const again = await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 0,
    });
    expect(again.kind).toBe('already_completed');
  });

  it('механика media_guess считается так же, как single_choice', async () => {
    const question = makeQuestion(QUESTION_IDS.easy1, 'easy', { correctOption: 2 });
    const repo = new FakeRepository(makeQuiz('media_guess'), [question]);
    const service = createAttemptsService(repo);
    const started = await service.startAttempt(QUIZ_ID);
    if (started.kind !== 'ok') throw new Error('start failed');

    const answer = await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 2,
    });
    if (answer.kind !== 'ok') throw new Error('answer failed');
    expect(answer.feedback.isCorrect).toBe(true);
    expect(answer.feedback.result).toEqual({
      type: 'score',
      correct: 1,
      total: 1,
      percentage: 100,
    });
  });
});

describe('attempts service — personality_match', () => {
  it('суммирует веса архетипов и выбирает победителя без адаптации', async () => {
    const questions = [
      makeQuestion(
        QUESTION_IDS.easy1,
        'easy',
        {
          correctOption: null,
          archetypeWeights: [{ hero: 1 }, { sage: 2 }],
        },
        1,
      ),
      makeQuestion(
        QUESTION_IDS.hard1,
        'hard',
        {
          correctOption: null,
          archetypeWeights: [{ hero: 1 }, { sage: 2 }],
        },
        2,
      ),
    ];
    const repo = new FakeRepository(makeQuiz('personality_match'), questions);
    const service = createAttemptsService(repo);
    const started = await service.startAttempt(QUIZ_ID);
    if (started.kind !== 'ok') throw new Error('start failed');

    const first = await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.easy1,
      selectedOption: 1,
    });
    if (first.kind !== 'ok') throw new Error('first failed');
    expect(first.feedback.isCorrect).toBeNull();
    // Без адаптации следующим идёт оставшийся вопрос, даже если он hard.
    expect(first.feedback.nextQuestion?.id).toBe(QUESTION_IDS.hard1);

    const second = await service.submitAnswer(started.attempt.id, {
      questionId: QUESTION_IDS.hard1,
      selectedOption: 1,
    });
    if (second.kind !== 'ok') throw new Error('second failed');
    expect(second.feedback.completed).toBe(true);
    expect(second.feedback.result).toEqual({
      type: 'archetype',
      archetype: 'sage',
      weights: { sage: 4 },
    });
    expect(second.feedback.score).toBe(0);
  });
});

describe('attempts service — граничные случаи', () => {
  it('несуществующий опросник → quiz_not_found', async () => {
    const service = createAttemptsService(new FakeRepository(null, []));
    expect((await service.startAttempt(QUIZ_ID)).kind).toBe('quiz_not_found');
  });

  it('опросник без вопросов → no_questions', async () => {
    const service = createAttemptsService(new FakeRepository(makeQuiz('single_choice'), []));
    expect((await service.startAttempt(QUIZ_ID)).kind).toBe('no_questions');
  });

  it('несуществующая попытка → not_found', async () => {
    const service = createAttemptsService(new FakeRepository(makeQuiz('single_choice'), []));
    expect(
      (
        await service.submitAnswer(ATTEMPT_ID, {
          questionId: QUESTION_IDS.easy1,
          selectedOption: 0,
        })
      ).kind,
    ).toBe('not_found');
    expect((await service.getAttempt(ATTEMPT_ID)).kind).toBe('not_found');
  });

  it('parseStoredResult разбирает итог и игнорирует in_progress', () => {
    expect(parseAttemptResult('in_progress')).toBeNull();
    expect(parseAttemptResult('not json')).toBeNull();
    expect(
      parseAttemptResult(JSON.stringify({ type: 'score', correct: 1, total: 2, percentage: 50 })),
    ).toEqual({ type: 'score', correct: 1, total: 2, percentage: 50 });
  });
});
