import type { FC } from 'react';
import { cn } from '../../../lib/cn';

interface ProgressSegmentsProps {
  /** Всего вопросов в опроснике. */
  count: number;
  /** Верно/неверно по отвеченным вопросам; `null` — архетипы. */
  results: readonly (boolean | null)[];
  /**
   * Индекс вопроса, который сейчас показан игроку. `-1` — режим вердикта:
   * подсвечивать следующий вопрос, пока ответ ещё читают, нельзя.
   */
  currentIndex: number;
  className?: string;
}

/**
 * Прогресс прохождения из сегментов по числу вопросов.
 *
 * Сегмент — реальный вопрос, а не украшение: верные залиты `deep`, ошибочный —
 * `alert`, текущий выше остальных.
 */
export const ProgressSegments: FC<ProgressSegmentsProps> = ({
  count,
  results,
  currentIndex,
  className,
}) => (
  <div
    role="img"
    aria-label={`Отвечено ${results.length} из ${count}`}
    className={cn('flex items-end gap-1', className)}
  >
    {Array.from({ length: Math.max(count, 1) }, (_, index) => {
      const answered = index < results.length;
      const current = index === currentIndex;

      return (
        <span
          key={index}
          aria-hidden
          className={cn(
            'flex-1',
            answered
              ? results[index] === false
                ? 'h-1.5 bg-alert'
                : 'h-1.5 bg-deep'
              : current
                ? 'h-3 bg-line-strong'
                : 'h-1.5 bg-line',
          )}
        />
      );
    })}
  </div>
);
