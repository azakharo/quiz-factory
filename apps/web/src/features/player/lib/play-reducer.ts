import type { AnswerFeedbackDto, AttemptQuestionDto } from '@quiz-factory/shared';
import type { PlayState } from './types';

/**
 * Машина прохождения (Этап 11).
 *
 * Сервер — источник сложности, серии и следующего вопроса; редьюсер только
 * фиксирует шаги «выбор → ответ → следующий» и не пересчитывает правила
 * адаптации (ADR §3.4).
 */

export const initialPlayState: PlayState = {
  attemptId: null,
  questions: [],
  current: null,
  answeredCount: 0,
  results: [],
  selected: null,
  feedback: null,
  score: 0,
  streak: 0,
  streakBefore: 0,
  difficulty: null,
  completed: false,
};

export type PlayAction =
  | { type: 'started'; attemptId: string; questions: AttemptQuestionDto[] }
  | { type: 'select'; optionIndex: number }
  | { type: 'answered'; feedback: AnswerFeedbackDto }
  | { type: 'next' }
  | { type: 'reset' };

export function playReducer(state: PlayState, action: PlayAction): PlayState {
  switch (action.type) {
    case 'started': {
      const first = action.questions[0] ?? null;
      return {
        ...initialPlayState,
        attemptId: action.attemptId,
        questions: action.questions,
        current: first,
        difficulty: first?.difficulty ?? null,
      };
    }

    case 'select': {
      if (state.feedback || !state.current) return state;
      if (action.optionIndex < 0 || action.optionIndex >= state.current.options.length)
        return state;
      return { ...state, selected: action.optionIndex };
    }

    case 'answered': {
      return {
        ...state,
        feedback: action.feedback,
        answeredCount: state.answeredCount + 1,
        results: [...state.results, action.feedback.isCorrect],
        score: action.feedback.score,
        streakBefore: state.streak,
        streak: action.feedback.streak,
        completed: action.feedback.completed,
      };
    }

    case 'next': {
      if (!state.feedback || state.completed) return state;
      const next = state.feedback.nextQuestion;
      return {
        ...state,
        current: next,
        selected: null,
        feedback: null,
        difficulty: next?.difficulty ?? null,
      };
    }

    case 'reset':
      return initialPlayState;

    default:
      return state;
  }
}
