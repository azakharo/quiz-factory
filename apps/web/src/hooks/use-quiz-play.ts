import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toApiError } from '../api/http';
import { fetchPlayerQuizContext } from '../api/player';
import { initialPlayState, playReducer } from '../features/player/lib/play-reducer';
import { queryKeys } from './query-keys';
import { useStartAttempt, useSubmitAnswer } from './use-attempts';
import { useRecordAttempt } from './use-player-history';

/**
 * Прохождение опросника (Этап 11).
 *
 * Порядок: контекст (`canPlay` решает сервер) → старт попытки → ответы →
 * запись результата. Старт защищён `startedRef`, потому что StrictMode в dev
 * запускает эффект дважды и без гарда создал бы две попытки.
 */
export function useQuizPlay(quizId: string | undefined) {
  const contextQuery = useQuery({
    queryKey: queryKeys.player.quiz(quizId ?? 'none'),
    queryFn: async () => {
      if (!quizId) throw new Error('quizId не передан');
      return fetchPlayerQuizContext(quizId);
    },
    enabled: Boolean(quizId),
  });

  const [state, dispatch] = useReducer(playReducer, initialPlayState);
  const [answerError, setAnswerError] = useState<string | null>(null);

  const start = useStartAttempt(quizId ?? '');
  const submit = useSubmitAnswer(state.attemptId ?? '');
  const record = useRecordAttempt();

  const startedRef = useRef<string | null>(null);
  const recordedRef = useRef<string | null>(null);

  const startMutate = start.mutate;
  const submitMutate = submit.mutate;

  const canPlay = contextQuery.data?.canPlay === true;

  const beginAttempt = useCallback(() => {
    if (!quizId) return;

    startedRef.current = quizId;
    dispatch({ type: 'reset' });
    setAnswerError(null);

    startMutate(undefined, {
      onSuccess: (data) =>
        dispatch({ type: 'started', attemptId: data.attemptId, questions: data.questions }),
      onError: (error) => setAnswerError(toApiError(error).message),
    });
  }, [quizId, startMutate]);

  useEffect(() => {
    if (!quizId || !canPlay) return;
    if (startedRef.current === quizId) return;
    beginAttempt();
  }, [quizId, canPlay, beginAttempt]);

  useEffect(() => {
    const feedback = state.feedback;
    if (!feedback?.completed || !feedback.result) return;
    if (!state.attemptId || !quizId) return;
    if (recordedRef.current === state.attemptId) return;

    recordedRef.current = state.attemptId;
    record({
      attemptId: state.attemptId,
      quizId,
      completedAt: new Date().toISOString(),
      result: feedback.result,
    });
  }, [state.feedback, state.attemptId, quizId, record]);

  const select = useCallback((optionIndex: number) => {
    dispatch({ type: 'select', optionIndex });
  }, []);

  const answer = useCallback(() => {
    if (state.selected === null || !state.current || state.feedback) return;
    if (!state.attemptId) return;

    setAnswerError(null);
    submitMutate(
      { questionId: state.current.id, selectedOption: state.selected },
      {
        onSuccess: (feedback) => dispatch({ type: 'answered', feedback }),
        onError: (error) => setAnswerError(toApiError(error).message),
      },
    );
  }, [state.selected, state.current, state.feedback, state.attemptId, submitMutate]);

  const next = useCallback(() => {
    dispatch({ type: 'next' });
  }, []);

  const restart = useCallback(() => {
    beginAttempt();
  }, [beginAttempt]);

  return {
    contextQuery,
    context: contextQuery.data,
    canPlay,
    state,
    answerError,
    startError: start.error,
    isStarting: start.isPending,
    isSubmitting: submit.isPending,
    select,
    answer,
    next,
    restart,
  };
}
