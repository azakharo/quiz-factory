/**
 * Допустимые переходы жизненного цикла опросника (Этап 6, PRD §4.5).
 *
 * `draft → in_review → ready` с возвратом на доработку
 * (`in_review → draft`, `ready → in_review`). Состояния `generating`/`error`
 * управляются пайплайном генерации (Этап 5), а не редактором.
 */

import type { QuizStatus } from '../../db/schema.js';

/** Статусы, которыми управляет редактор. */
export type EditorialQuizStatus = 'draft' | 'in_review' | 'ready';

/** Допустимые переходы между редакционными статусами. */
export const QUIZ_STATUS_TRANSITIONS: Record<EditorialQuizStatus, readonly EditorialQuizStatus[]> =
  {
    draft: ['in_review'],
    in_review: ['ready', 'draft'],
    ready: ['in_review'],
  };

/** Можно ли перейти из `from` в `to` (совпадающий статус — no-op). */
export function canTransitionQuizStatus(from: QuizStatus, to: EditorialQuizStatus): boolean {
  if (from === to) return true;
  if (!isEditorialStatus(from)) return false;
  return QUIZ_STATUS_TRANSITIONS[from].includes(to);
}

export function isEditorialStatus(status: QuizStatus): status is EditorialQuizStatus {
  return status === 'draft' || status === 'in_review' || status === 'ready';
}
