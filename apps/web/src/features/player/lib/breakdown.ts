import type { AttemptDetail, Question } from '../../../types/models';
import type { AttemptBreakdownRow } from './types';

/**
 * Собирает разбор ответов для экрана результата (Этап 11).
 *
 * Вопросы приходят из обзора попытки; если вопрос исчез после перегенерации,
 * строка остаётся с пометкой «нет данных», а не выпадает из списка.
 */
export function buildBreakdown(
  attempt: AttemptDetail,
  questions: readonly Question[],
): AttemptBreakdownRow[] {
  const byId = new Map(questions.map((question) => [question.id, question]));

  return attempt.answers.map((answer, index) => {
    const question = byId.get(answer.questionId) ?? null;
    const selected = question?.options[answer.selectedOption] ?? null;
    const correct =
      question !== null && question.correctOption !== null
        ? (question.options[question.correctOption] ?? null)
        : null;

    return {
      questionId: answer.questionId,
      number: index + 1,
      questionText: question?.text ?? null,
      selectedOptionText: selected ?? '—',
      correctOptionText: correct,
      difficulty: answer.difficulty,
      isCorrect: answer.isCorrect,
    };
  });
}
