import { lazy, Suspense, type FC, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './query-client';

/**
 * Devtools грузятся отдельным чанком и только в dev-сборке: при
 * `import.meta.env.DEV === false` динамический импорт вырезается из бандла.
 */
const QueryDevtools = import.meta.env.DEV
  ? lazy(async () => {
      const { ReactQueryDevtools } = await import('@tanstack/react-query-devtools');
      return { default: ReactQueryDevtools };
    })
  : null;

interface AppProvidersProps {
  children: ReactNode;
}

/** Провайдеры приложения: кэш запросов и devtools в dev-сборке. */
export const AppProviders: FC<AppProvidersProps> = ({ children }) => (
  <QueryClientProvider client={queryClient}>
    {children}
    {QueryDevtools ? (
      <Suspense fallback={null}>
        <QueryDevtools buttonPosition="bottom-right" initialIsOpen={false} />
      </Suspense>
    ) : null}
  </QueryClientProvider>
);
