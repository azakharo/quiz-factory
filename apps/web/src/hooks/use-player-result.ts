import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAttemptReview } from '../api/player';
import { queryKeys } from './query-keys';
import { usePlayerHistory, useRecordAttempt } from './use-player-history';

/**
 * `GET /attempts/:id/review` — обзор завершённой попытки (Этап 11).
 *
 * Побочный эффект один: попытка записывается в локальную историю. Запись
 * идемпотентна по `attemptId`, поэтому открытие результата по прямой ссылке
 * не создаёт дубль и не зависит от того, дошли ли мы до конца в плеере.
 */
export function usePlayerResult(attemptId: string | undefined) {
  const query = useQuery({
    queryKey: queryKeys.attempts.review(attemptId ?? 'none'),
    queryFn: async () => {
      if (!attemptId) throw new Error('attemptId не передан');
      return fetchAttemptReview(attemptId);
    },
    enabled: Boolean(attemptId),
  });

  const record = useRecordAttempt();
  const history = usePlayerHistory();
  const recordedRef = useRef<string | null>(null);

  useEffect(() => {
    const review = query.data;
    if (!attemptId || !review || review.attempt.status !== 'completed') return;

    const result = review.attempt.result;
    if (!result) return;
    if (recordedRef.current === attemptId) return;

    // Плеер уже записал попытку с временем завершения — не затираем его
    // временем создания попытки при открытии результата.
    if (history.some((item) => item.attemptId === attemptId)) {
      recordedRef.current = attemptId;
      return;
    }

    recordedRef.current = attemptId;
    record({
      attemptId,
      quizId: review.attempt.quizId,
      completedAt: review.attempt.createdAt.toISOString(),
      result,
    });
  }, [attemptId, query.data, history, record]);

  return query;
}
