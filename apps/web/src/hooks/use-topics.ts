import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createTopicQuizzes,
  fetchTopic,
  fetchTopicMaterials,
  fetchTopics,
  fetchTopicQuizzes,
  refreshTopics,
} from '../api/topics';
import { queryKeys } from './query-keys';

/** Пока хотя бы один опросник в статусе `generating` — опрашиваем статусы. */
const GENERATION_POLL_INTERVAL_MS = 2_000;

/** Список трендовых тем с метриками популярности (PRD §4.1). */
export function useTopics() {
  return useQuery({
    queryKey: queryKeys.topics.all,
    queryFn: fetchTopics,
  });
}

/** `POST /topics/refresh` — обновление списка тем (живой источник или кэш). */
export function useRefreshTopics() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: refreshTopics,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.all });
    },
  });
}

export function useTopic(topicId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.topics.detail(topicId ?? 'none'),
    queryFn: async () => {
      if (!topicId) throw new Error('topicId не передан');
      return fetchTopic(topicId);
    },
    enabled: Boolean(topicId),
  });
}

/** Собранная фактура темы: текстовые блоки, изображения, ссылки (ADR §3.3). */
export function useTopicMaterials(topicId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.topics.materials(topicId ?? 'none'),
    queryFn: async () => (topicId ? fetchTopicMaterials(topicId) : []),
    enabled: Boolean(topicId),
  });
}

/**
 * Пять опросников темы с прогрессом генерации.
 *
 * Поллинг включается только когда есть незавершённые джобы, — на готовых
 * опросниках лишних запросов нет.
 */
export function useTopicQuizzes(topicId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.topics.quizzes(topicId ?? 'none'),
    queryFn: async () => (topicId ? fetchTopicQuizzes(topicId) : []),
    enabled: Boolean(topicId),
    refetchInterval: (query) =>
      query.state.data?.some((quiz) => quiz.status === 'generating')
        ? GENERATION_POLL_INTERVAL_MS
        : false,
  });
}

/** `POST /topics/:id/quizzes` — создаёт 5 записей и 5 независимых джоб. */
export function useCreateTopicQuizzes(topicId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => createTopicQuizzes(topicId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.topics.quizzes(topicId) });
    },
  });
}
