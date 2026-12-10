import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchQuiz,
  fetchQuizQuestions,
  regenerateQuiz,
  retryQuiz,
  updateQuizStatus,
} from '../api/quizzes';
import type { EditorialQuizStatus } from '../types/models';
import { queryKeys } from './query-keys';

/**
 * Пока опросник в статусе `generating`, редактор и матрица генерации
 * перечитывают его состояние раз в две секунды.
 */
const GENERATION_POLL_INTERVAL_MS = 2_000;

/** `GET /quizzes/:id` — карточка опросника; поллинг только во время генерации. */
export function useQuiz(quizId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.quizzes.detail(quizId ?? 'none'),
    queryFn: async () => {
      if (!quizId) throw new Error('quizId не передан');
      return fetchQuiz(quizId);
    },
    enabled: Boolean(quizId),
    refetchInterval: (query) =>
      query.state.data?.status === 'generating' ? GENERATION_POLL_INTERVAL_MS : false,
  });
}

/**
 * `GET /quizzes/:id/questions` — содержимое редактора.
 *
 * Пока идёт генерация, список перечитывается вместе с карточкой: воркер
 * заменяет неподтверждённые вопросы по завершении сохранения.
 */
export function useQuizQuestions(quizId: string | undefined, poll = false) {
  return useQuery({
    queryKey: queryKeys.quizzes.questions(quizId ?? 'none'),
    queryFn: async () => (quizId ? fetchQuizQuestions(quizId) : []),
    enabled: Boolean(quizId),
    refetchInterval: poll ? GENERATION_POLL_INTERVAL_MS : false,
  });
}

/**
 * Мутации опросника (Этапы 5–6).
 *
 * Все они меняют состояние джобы или статуса, поэтому инвалидируют и ветку
 * `topics` (статусы генерации в списке по теме), и `quizzes` (карточка
 * опросника в редакторе).
 */
export function useRetryQuiz(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => retryQuiz(quizId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.all });
    },
  });
}

export function useUpdateQuizStatus(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (status: EditorialQuizStatus) => updateQuizStatus(quizId, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.all });
    },
  });
}

export function useRegenerateQuiz(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => regenerateQuiz(quizId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.all });
    },
  });
}
