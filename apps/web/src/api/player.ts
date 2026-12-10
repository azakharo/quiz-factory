import type {
  AttemptReviewDto,
  PlayerCatalogDto,
  PlayerQuizContextDto,
} from '@quiz-factory/shared';
import type { AttemptReview, PlayerCatalog, PlayerQuizContext } from '../types/models';
import { http } from './http';
import { toAttemptReview, toPlayerCatalog, toPlayerQuizContext } from './mappers';

/**
 * Клиент читающей модели плеера (Этап 11).
 *
 * Каталог, контекст прохождения и обзор попытки приходят одним запросом на
 * экран: клиент не склеивает темы с опросниками и не решает, что играбельно.
 */

/** `GET /player/catalog` — темы с готовыми опросниками и счётчики. */
export async function fetchPlayerCatalog(): Promise<PlayerCatalog> {
  const { data } = await http.get<PlayerCatalogDto>('/player/catalog');
  return toPlayerCatalog(data);
}

/** `GET /player/quizzes/:id` — опросник, тема, число вопросов и `canPlay`. */
export async function fetchPlayerQuizContext(quizId: string): Promise<PlayerQuizContext> {
  const { data } = await http.get<PlayerQuizContextDto>(`/player/quizzes/${quizId}`);
  return toPlayerQuizContext(data);
}

/**
 * `GET /attempts/:id/review` — обзор завершённой попытки.
 *
 * Вопросы с правильными ответами приходят только после завершения; для
 * незавершённой попытки сервер отвечает `409`.
 */
export async function fetchAttemptReview(attemptId: string): Promise<AttemptReview> {
  const { data } = await http.get<AttemptReviewDto>(`/attempts/${attemptId}/review`);
  return toAttemptReview(data);
}
