import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/** Скелетон списка тем: та же геометрия строк, что и у готовой ведомости. */
export const TopicsSkeleton: FC = () => (
  <div aria-hidden className="border-b border-line">
    <div className="flex items-center gap-3 border-b border-line-strong py-3">
      <Skeleton className="h-3 w-4" />
      <Skeleton className="h-3 w-24" />
      <Skeleton className="ml-auto h-3 w-14" />
    </div>
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="flex items-start gap-3 border-b border-line py-4">
        <Skeleton className="h-3 w-4" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-3.5 w-[70%]" />
          <Skeleton className="h-2.5 w-[40%]" />
        </div>
        <div className="hidden w-[92px] space-y-2 sm:block">
          <Skeleton className="h-2.5 w-full" />
          <Skeleton className="h-2.5 w-4/5" />
        </div>
        <Skeleton className="h-5 w-10" />
      </div>
    ))}
  </div>
);
