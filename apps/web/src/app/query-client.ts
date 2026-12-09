import { QueryClient } from '@tanstack/react-query';

/**
 * Единый клиент TanStack Query.
 *
 * `staleTime` 30 секунд: список тем и профиль адаптации меняются редко, а
 * точечные обновления делаются инвалидацией из хуков. Поллинг статусов
 * генерации задаётся отдельно в `useTopicQuizzes`.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
