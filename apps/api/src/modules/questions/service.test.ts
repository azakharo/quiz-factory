import { describe, it, expect } from 'vitest';
import type { Question } from '../../db/schema.js';
import { createQuestionsService } from './service.js';
import type {
  QuestionUpdatePatch,
  QuestionsRepository,
  QuestionWithMechanic,
} from './repository.js';

/**
 * Юнит-тесты редактирования/верификации вопросов (Этап 6).
 * PostgreSQL не нужен: репозиторий подменён in-memory фейком (DI).
 */

const QUIZ_ID = '22222222-2222-4222-8222-222222222222';
const QUESTION_ID = '55555555-5555-4555-8555-555555555555';

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: QUESTION_ID,
    quizId: QUIZ_ID,
    text: 'В каком году вышел роман?',
    options: ['1965', '1975', '1985'],
    correctOption: 0,
    archetypeWeights: null,
    difficulty: 'medium',
    mediaUrl: null,
    explanation: 'Роман вышел в 1965 году.',
    sourceMaterialId: null,
    sourceQuote: null,
    sourceDeeplink: null,
    isVerified: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

class FakeRepository implements QuestionsRepository {
  question: Question | null;
  mechanic: 'single_choice' | 'media_guess' | 'personality_match' = 'single_choice';
  lastPatch: QuestionUpdatePatch | null = null;

  constructor(question: Question | null) {
    this.question = question;
  }

  async getQuestionWithMechanic(): Promise<QuestionWithMechanic | null> {
    if (!this.question) return null;
    return { question: this.question, mechanic: this.mechanic };
  }

  async listQuestionsByQuiz(): Promise<Question[]> {
    return this.question ? [this.question] : [];
  }

  async updateQuestion(_id: string, patch: QuestionUpdatePatch): Promise<Question | null> {
    if (!this.question) return null;
    this.lastPatch = patch;
    this.question = { ...this.question, ...patch };
    return this.question;
  }

  async verifyQuestion(): Promise<Question | null> {
    if (!this.question) return null;
    this.question = { ...this.question, isVerified: true };
    return this.question;
  }
}

describe('questions service', () => {
  it('правка выставляет is_verified=true', async () => {
    const repo = new FakeRepository(makeQuestion());
    const service = createQuestionsService(repo);

    const result = await service.updateQuestion(QUESTION_ID, { text: 'Новый текст' });

    expect(result.kind).toBe('ok');
    expect(repo.lastPatch?.isVerified).toBe(true);
    expect(repo.question?.text).toBe('Новый текст');
  });

  it('отклоняет correctOption вне диапазона вариантов', async () => {
    const repo = new FakeRepository(makeQuestion());
    const service = createQuestionsService(repo);

    const result = await service.updateQuestion(QUESTION_ID, { correctOption: 3 });

    expect(result).toMatchObject({ kind: 'invalid' });
  });

  it('personality_match не может иметь правильный ответ', async () => {
    const repo = new FakeRepository(
      makeQuestion({ correctOption: null, archetypeWeights: [{ hero: 1 }, { sage: 1 }, {}] }),
    );
    repo.mechanic = 'personality_match';
    const service = createQuestionsService(repo);

    const result = await service.updateQuestion(QUESTION_ID, { correctOption: 1 });

    expect(result).toMatchObject({ kind: 'invalid' });
  });

  it('пустой патч отклоняется', async () => {
    const repo = new FakeRepository(makeQuestion());
    const service = createQuestionsService(repo);

    const result = await service.updateQuestion(QUESTION_ID, {});

    expect(result).toMatchObject({ kind: 'invalid' });
  });

  it('verify выставляет флаг без изменения полей', async () => {
    const repo = new FakeRepository(makeQuestion());
    const service = createQuestionsService(repo);

    const result = await service.verifyQuestion(QUESTION_ID);

    expect(result.kind).toBe('ok');
    expect(repo.question?.isVerified).toBe(true);
  });

  it('несуществующий вопрос → not_found', async () => {
    const repo = new FakeRepository(null);
    const service = createQuestionsService(repo);

    expect((await service.updateQuestion(QUESTION_ID, { text: 'x' })).kind).toBe('not_found');
    expect((await service.verifyQuestion(QUESTION_ID)).kind).toBe('not_found');
  });

  it('правка текста уведомляет слушателя авто-адаптации (Этап 8)', async () => {
    const repo = new FakeRepository(makeQuestion({ text: 'Очень длинный исходный вопрос' }));
    const calls: { oldText: string; newText: string }[] = [];
    const service = createQuestionsService(repo, {
      onQuestionEdited: {
        async onQuestionEdited(input) {
          calls.push(input);
        },
      },
    });

    await service.updateQuestion(QUESTION_ID, { text: 'Короткий вопрос' });

    expect(calls).toEqual([
      { oldText: 'Очень длинный исходный вопрос', newText: 'Короткий вопрос' },
    ]);
  });

  it('правка без изменения текста не вызывает слушателя', async () => {
    const repo = new FakeRepository(makeQuestion({ text: 'Текст' }));
    let called = 0;
    const service = createQuestionsService(repo, {
      onQuestionEdited: {
        async onQuestionEdited() {
          called++;
        },
      },
    });

    await service.updateQuestion(QUESTION_ID, { explanation: 'Новое объяснение' });

    expect(called).toBe(0);
  });
});
