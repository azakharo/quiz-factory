import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/** Скелетон прохождения: табло, лист вопроса и варианты. */
export const PlaySkeleton: FC = () => (
  <div aria-busy className="mt-4">
    <div className="flex items-end justify-between border-b border-line-strong pb-4">
      <Skeleton className="h-14 w-20" />
      <div className="flex gap-6">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-14" />
      </div>
    </div>
    <div className="mt-4 border border-line bg-surface p-4">
      <Skeleton className="h-7 w-3/4" />
      <Skeleton className="mt-4 h-[193px] w-full" />
      <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
        {[0, 1, 2, 3].map((option) => (
          <Skeleton key={option} className="h-14" />
        ))}
      </div>
    </div>
  </div>
);
