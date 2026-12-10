import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/** Скелетон результата: табло, строки разбора и плитки «Ещё по теме». */
export const ResultSkeleton: FC = () => (
  <div aria-busy className="mt-4">
    <div className="border border-line bg-surface p-6">
      <div className="flex flex-wrap gap-8">
        <Skeleton className="h-20 w-40" />
        <Skeleton className="h-20 w-24" />
        <Skeleton className="ml-auto h-16 w-56" />
      </div>
    </div>
    <div className="mt-7 border-t border-line-strong pt-5">
      <Skeleton className="h-6 w-44" />
      <div className="mt-4 space-y-3">
        {[0, 1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-12" />
        ))}
      </div>
    </div>
  </div>
);
