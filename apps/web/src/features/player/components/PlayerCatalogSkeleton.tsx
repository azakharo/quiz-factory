import type { FC } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';

/**
 * Скелетон каталога: геометрия полосы темы повторяется, поэтому при
 * появлении данных раскладка не прыгает.
 */
export const PlayerCatalogSkeleton: FC = () => (
  <div aria-busy className="mt-4">
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className="border-b border-line py-5">
        <div className="flex items-baseline justify-between gap-4">
          <Skeleton className="h-6 w-6" />
          <Skeleton className="h-7 w-10" />
        </div>
        <Skeleton className="mt-3 h-5 w-3/4" lines={0} />
        <Skeleton className="mt-2 h-3 w-1/3" />
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((tile) => (
            <Skeleton key={tile} className="h-[74px]" />
          ))}
        </div>
      </div>
    ))}
  </div>
);
