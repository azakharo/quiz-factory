import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdateQuestionInput } from '@quiz-factory/shared';
import { updateQuestion, verifyQuestion } from '../api/questions';
import { queryKeys } from './query-keys';

/**
 * Правка и подтверждение вопросов (Этап 6, ADR §3.3).
 *
 * Любая правка сервером выставляет `is_verified = true`, поэтому после мутации
 * сбрасываем кэш вопроса и списков, где он может встречаться.
 */
export function useUpdateQuestion(questionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateQuestionInput) => updateQuestion(questionId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.detail(questionId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      // Список вопросов редактора живёт в ветке `quizzes`.
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.all });
    },
  });
}

export function useVerifyQuestion(questionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => verifyQuestion(questionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.questions.detail(questionId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.all });
    },
  });
}
