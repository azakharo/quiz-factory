import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/** Скелетон ведомости generation: пять строк по четыре ячейки этапов. */
export const GenerationSkeleton: FC = () => (
  <div aria-hidden className="border-t border-line-strong">
    <div className="flex items-center gap-4 border-b border-line-strong py-3">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="ml-auto h-3 w-20" />
    </div>
    {Array.from({ length: 5 }, (_, index) => (
      <div
        key={index}
        className="flex flex-col gap-3 border-b border-line py-4 md:h-24 md:flex-row md:items-center md:gap-4 md:py-0"
      >
        <div className="w-full space-y-2 md:w-[240px]">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-2.5 w-1/2" />
        </div>
        <div className="flex flex-1 gap-3">
          {Array.from({ length: 4 }, (_, cellIndex) => (
            <div key={cellIndex} className="flex flex-1 items-center gap-2">
              <Skeleton className="h-[6px] w-[6px]" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-3 w-24 md:w-[150px]" />
      </div>
    ))}
  </div>
);
