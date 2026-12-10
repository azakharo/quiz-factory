import type { AnswerFeedbackDto, AttemptQuestionDto, Difficulty } from '@quiz-factory/shared';

/**
 * Модели экранов плеера (Этап 11).
 *
 * Состояние прохождения живёт в `playReducer`: страница только рисует то, что
 * вернул сервер, и не считает сложность, серию или результат сама.
 */

export interface PlayState {
  attemptId: string | null;
  /** Пул вопросов, пришедший со стартом попытки. */
  questions: AttemptQuestionDto[];
  current: AttemptQuestionDto | null;
  answeredCount: number;
  /** Верно/неверно по уже отвеченным вопросам (`null` — архетипы). */
  results: (boolean | null)[];
  selected: number | null;
  feedback: AnswerFeedbackDto | null;
  score: number;
  streak: number;
  /** Серия до текущего ответа — для показа «2 → 0». */
  streakBefore: number;
  difficulty: Difficulty | null;
  completed: boolean;
}

/** Строка разбора ответов на экране результата. */
export interface AttemptBreakdownRow {
  questionId: string;
  number: number;
  /** `null`, если вопрос удалён перегенерацией после прохождения. */
  questionText: string | null;
  selectedOptionText: string;
  correctOptionText: string | null;
  difficulty: Difficulty;
  isCorrect: boolean | null;
}
