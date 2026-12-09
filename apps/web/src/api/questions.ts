import type { QuestionDto, UpdateQuestionInput } from '@quiz-factory/shared';
import type { Question } from '../types/models';
import { http } from './http';
import { toQuestion } from './mappers';

/** Клиент модуля `questions` (Этап 6). */

/** `PATCH /questions/:id` — любая правка выставляет `is_verified = true`. */
export async function updateQuestion(
  questionId: string,
  input: UpdateQuestionInput,
): Promise<Question> {
  const { data } = await http.patch<QuestionDto>(`/questions/${questionId}`, input);
  return toQuestion(data);
}

/** `POST /questions/:id/verify` — явное подтверждение факта редактором. */
export async function verifyQuestion(questionId: string): Promise<Question> {
  const { data } = await http.post<QuestionDto>(`/questions/${questionId}/verify`);
  return toQuestion(data);
}
