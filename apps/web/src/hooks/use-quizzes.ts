import { useMutation, useQueryClient } from '@tanstack/react-query';
import { regenerateQuiz, retryQuiz, updateQuizStatus } from '../api/quizzes';
import type { EditorialQuizStatus } from '../types/models';
import { queryKeys } from './query-keys';

/**
 * Мутации опросника (Этапы 5–6).
 *
 * Все они меняют состояние джобы или статуса, поэтому инвалидируют ветку
 * `topics` целиком: статусы генерации живут в `topics/:id/quizzes`.
 */
export function useRetryQuiz(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => retryQuiz(quizId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
    },
  });
}

export function useUpdateQuizStatus(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (status: EditorialQuizStatus) => updateQuizStatus(quizId, status),
    onSuccess: async (quiz) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.detail(quiz.id) });
    },
  });
}

export function useRegenerateQuiz(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => regenerateQuiz(quizId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.detail(quizId) });
    },
  });
}
