import type { FC } from 'react';
import { cn } from '../../lib/cn';

interface SkeletonProps {
  className?: string;
  /** Число текстовых строк вместо одного блока. */
  lines?: number;
}

/**
 * Заглушка загрузки. Геометрия повторяет будущие строки, поэтому при
 * появлении данных раскладка не прыгает.
 */
export const Skeleton: FC<SkeletonProps> = ({ className, lines }) => {
  if (lines && lines > 0) {
    return (
      <div aria-hidden className={cn('space-y-2', className)}>
        {Array.from({ length: lines }, (_, index) => (
          <div key={index} className="h-3 bg-well motion-safe:animate-pulse" />
        ))}
      </div>
    );
  }

  return <div aria-hidden className={cn('bg-well motion-safe:animate-pulse', className)} />;
};
