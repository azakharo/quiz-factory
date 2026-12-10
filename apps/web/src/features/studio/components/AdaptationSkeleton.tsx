import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/** Скелетон панели адаптации: четыре строки параметров и журнал. */
export const AdaptationSkeleton: FC = () => (
  <div aria-hidden className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
    <div className="space-y-4 border border-line p-[3px]">
      <div className="space-y-4 border border-line-strong bg-surface px-5 py-5">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="grid gap-2 border-b border-line pb-4 md:grid-cols-[200px_minmax(0,1fr)]">
            <Skeleton className="h-3 w-32" />
            <div className="space-y-2">
              <Skeleton className="h-10 w-full md:w-2/3" />
              <Skeleton className="h-2.5 w-1/2" />
            </div>
          </div>
        ))}
        <Skeleton className="h-10 w-44" />
      </div>
    </div>

    <div className="space-y-3 border border-line p-[3px]">
      <div className="space-y-3 border border-line-strong bg-surface px-4 py-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="space-y-2 border-b border-line pb-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-2.5 w-2/3" />
            <Skeleton className="h-2.5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  </div>
);
