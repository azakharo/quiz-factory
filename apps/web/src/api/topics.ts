import type {
  QuizDto,
  RefreshTopicsResultDto,
  SourceMaterialDto,
  TopicDto,
} from '@quiz-factory/shared';
import type { Quiz, SourceMaterial, Topic } from '../types/models';
import { http, REFRESH_REQUEST_TIMEOUT_MS } from './http';
import { toQuiz, toSourceMaterial, toTopic } from './mappers';

/** Клиент модуля `topics` (Этап 3) и запуска генерации по теме (Этап 5). */

export async function fetchTopics(): Promise<Topic[]> {
  const { data } = await http.get<TopicDto[]>('/topics');
  return data.map(toTopic);
}

/** `POST /topics/refresh` — живой парсинг источника либо кэш-фоллбэк. */
export async function refreshTopics(): Promise<RefreshTopicsResultDto> {
  const { data } = await http.post<RefreshTopicsResultDto>(
    '/topics/refresh',
    undefined,
    { timeout: REFRESH_REQUEST_TIMEOUT_MS },
  );
  return data;
}

export async function fetchTopic(topicId: string): Promise<Topic> {
  const { data } = await http.get<TopicDto>(`/topics/${topicId}`);
  return toTopic(data);
}

export async function fetchTopicMaterials(topicId: string): Promise<SourceMaterial[]> {
  const { data } = await http.get<SourceMaterialDto[]>(`/topics/${topicId}/materials`);
  return data.map(toSourceMaterial);
}

export async function fetchTopicQuizzes(topicId: string): Promise<Quiz[]> {
  const { data } = await http.get<QuizDto[]>(`/topics/${topicId}/quizzes`);
  return data.map(toQuiz);
}

/** `POST /topics/:id/quizzes` — 5 независимых джоб генерации. */
export async function createTopicQuizzes(topicId: string): Promise<Quiz[]> {
  const { data } = await http.post<QuizDto[]>(`/topics/${topicId}/quizzes`);
  return data.map(toQuiz);
}
