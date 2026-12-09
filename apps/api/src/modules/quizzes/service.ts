/**
 * Жизненный цикл опросника (Этап 6, PRD §4.5).
 *
 * Логика допустимых переходов — в `transitions.ts` (покрыта юнит-тестами).
 * Здесь — загрузка и сохранение статуса через репозиторий генерации.
 */

import type { Quiz } from '../../db/schema.js';
import { getQuizById, updateQuizStatus } from '../../jobs/generation/repository.js';
import { canTransitionQuizStatus, type EditorialQuizStatus } from './transitions.js';

export type ChangeQuizStatusResult =
  | { kind: 'ok'; quiz: Quiz }
  | { kind: 'not_found' }
  | { kind: 'invalid_transition'; message: string };

/** Применяет переход статуса с проверкой допустимости. */
export async function changeQuizStatus(
  quizId: string,
  to: EditorialQuizStatus,
): Promise<ChangeQuizStatusResult> {
  const quiz = await getQuizById(quizId);
  if (!quiz) return { kind: 'not_found' };
  if (!canTransitionQuizStatus(quiz.status, to)) {
    return {
      kind: 'invalid_transition',
      message: `Cannot transition quiz from "${quiz.status}" to "${to}"`,
    };
  }
  if (quiz.status === to) {
    return { kind: 'ok', quiz };
  }

  const updated = await updateQuizStatus(quizId, to);
  return { kind: 'ok', quiz: updated ?? { ...quiz, status: to } };
}
