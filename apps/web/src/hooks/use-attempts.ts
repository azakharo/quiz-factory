import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SubmitAnswerInput } from '@quiz-factory/shared';
import { fetchAttempt, startAttempt, submitAnswer } from '../api/attempts';
import { queryKeys } from './query-keys';

/** Прохождения и адаптивная сложность (Этап 7). */

/** `POST /quizzes/:id/attempts` — старт прохождения с упорядоченным пулом вопросов. */
export function useStartAttempt(quizId: string) {
  return useMutation({
    mutationFn: () => startAttempt(quizId),
  });
}

/**
 * `POST /attempts/:id/answer` — ответ игрока.
 *
 * Сервер сам обновляет streak и выбирает следующий вопрос, поэтому после
 * ответа инвалидируется детальный результат прохождения.
 */
export function useSubmitAnswer(attemptId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SubmitAnswerInput) => submitAnswer(attemptId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.attempts.detail(attemptId) });
    },
  });
}

/** `GET /attempts/:id` — результат с траекторией сложности. */
export function useAttempt(attemptId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.attempts.detail(attemptId ?? 'none'),
    queryFn: async () => {
      if (!attemptId) throw new Error('attemptId не передан');
      return fetchAttempt(attemptId);
    },
    enabled: Boolean(attemptId),
  });
}
