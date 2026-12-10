import type { StoredAttempt } from '../../../lib/player-history';

/**
 * Подпись прогресса плитки каталога (Этап 11).
 *
 * Показывается последняя попытка, а не лучшая: так решил редактор продукта.
 * Для викторин это процент, для личностного теста — итоговый архетип, потому
 * что процента там не существует.
 */
export function progressLabel(attempt: StoredAttempt | null | undefined): string | null {
  if (!attempt) return null;
  if (attempt.result.type === 'score') return `${attempt.result.percentage}%`;
  return attempt.result.archetype;
}
