import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/** Скелетон редактора: колонка очереди и форма вопроса той же геометрии. */
export const QuizEditorSkeleton: FC = () => (
  <div aria-hidden className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[200px_minmax(0,1fr)]">
    <div className="hidden space-y-3 xl:block">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="space-y-2 border-b border-line pb-3">
          <Skeleton className="h-3 w-4" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-2.5 w-2/3" />
        </div>
      ))}
    </div>

    <div className="space-y-4 border border-line p-[3px]">
      <div className="space-y-4 border border-line-strong bg-surface px-5 py-5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-10 w-44" />
      </div>
    </div>
  </div>
);
