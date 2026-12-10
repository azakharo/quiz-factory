import { describe, expect, it } from 'vitest';
import type { AnswerFeedbackDto, AttemptQuestionDto } from '@quiz-factory/shared';
import { initialPlayState, playReducer } from './play-reducer';

/** Тесты машины прохождения (Этап 11): только переходы, без расчётов. */

function question(id: string, difficulty: AttemptQuestionDto['difficulty']): AttemptQuestionDto {
  return { id, text: `Вопрос ${id}`, options: ['A', 'B', 'C'], difficulty, mediaUrl: null };
}

const FIRST = question('q1', 'easy');
const SECOND = question('q2', 'medium');

function feedback(overrides: Partial<AnswerFeedbackDto> = {}): AnswerFeedbackDto {
  return {
    attemptId: 'attempt',
    questionId: FIRST.id,
    isCorrect: true,
    correctOption: 0,
    explanation: 'Потому что.',
    score: 1,
    streak: 1,
    nextQuestion: SECOND,
    completed: false,
    result: null,
    ...overrides,
  };
}

describe('play reducer', () => {
  it('стартует с первым вопросом пула', () => {
    const state = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST, SECOND],
    });

    expect(state.current).toEqual(FIRST);
    expect(state.difficulty).toBe('easy');
    expect(state.answeredCount).toBe(0);
  });

  it('выбирает вариант и не принимает выбор после ответа', () => {
    const started = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST, SECOND],
    });

    const selected = playReducer(started, { type: 'select', optionIndex: 2 });
    expect(selected.selected).toBe(2);

    const outOfRange = playReducer(selected, { type: 'select', optionIndex: 9 });
    expect(outOfRange.selected).toBe(2);

    const answered = playReducer(selected, { type: 'answered', feedback: feedback() });
    const afterAnswer = playReducer(answered, { type: 'select', optionIndex: 1 });
    expect(afterAnswer.selected).toBe(2);
  });

  it('после ответа переносит серию, счёт и результат', () => {
    const started = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST, SECOND],
    });
    const beforeAnswer = playReducer(started, { type: 'select', optionIndex: 0 });
    const answered = playReducer(beforeAnswer, {
      type: 'answered',
      feedback: feedback({ streak: 3, score: 2 }),
    });

    expect(answered.streakBefore).toBe(0);
    expect(answered.streak).toBe(3);
    expect(answered.score).toBe(2);
    expect(answered.results).toEqual([true]);
    expect(answered.answeredCount).toBe(1);
  });

  it('переходит к следующему вопросу и сбрасывает выбор', () => {
    const started = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST, SECOND],
    });
    const answered = playReducer(playReducer(started, { type: 'select', optionIndex: 0 }), {
      type: 'answered',
      feedback: feedback(),
    });

    const next = playReducer(answered, { type: 'next' });

    expect(next.current).toEqual(SECOND);
    expect(next.difficulty).toBe('medium');
    expect(next.selected).toBeNull();
    expect(next.feedback).toBeNull();
  });

  it('на последнем вопросе фиксирует завершение и не двигается дальше', () => {
    const started = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST],
    });
    const answered = playReducer(started, {
      type: 'answered',
      feedback: feedback({
        nextQuestion: null,
        completed: true,
        result: { type: 'score', correct: 1, total: 1, percentage: 100 },
      }),
    });

    expect(answered.completed).toBe(true);
    expect(playReducer(answered, { type: 'next' })).toBe(answered);
  });

  it('для архетипов сохраняет null вместо вердикта', () => {
    const started = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST],
    });
    const answered = playReducer(started, {
      type: 'answered',
      feedback: feedback({ isCorrect: null, correctOption: null }),
    });

    expect(answered.results).toEqual([null]);
  });

  it('сбрасывается к начальному состоянию', () => {
    const started = playReducer(initialPlayState, {
      type: 'started',
      attemptId: 'attempt',
      questions: [FIRST],
    });

    expect(playReducer(started, { type: 'reset' })).toEqual(initialPlayState);
  });
});
