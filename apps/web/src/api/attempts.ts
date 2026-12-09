import type {
  AnswerFeedbackDto,
  AttemptDetailDto,
  StartAttemptResponseDto,
  SubmitAnswerInput,
} from '@quiz-factory/shared';
import type { AttemptDetail } from '../types/models';
import { http } from './http';
import { toAttemptDetail } from './mappers';

/** Клиент модуля `attempts` (Этап 7): старт, ответ, результат. */

export async function startAttempt(quizId: string): Promise<StartAttemptResponseDto> {
  const { data } = await http.post<StartAttemptResponseDto>(`/quizzes/${quizId}/attempts`);
  return data;
}

export async function submitAnswer(
  attemptId: string,
  input: SubmitAnswerInput,
): Promise<AnswerFeedbackDto> {
  const { data } = await http.post<AnswerFeedbackDto>(`/attempts/${attemptId}/answer`, input);
  return data;
}

export async function fetchAttempt(attemptId: string): Promise<AttemptDetail> {
  const { data } = await http.get<AttemptDetailDto>(`/attempts/${attemptId}`);
  return toAttemptDetail(data);
}
