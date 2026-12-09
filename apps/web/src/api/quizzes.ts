import type { QuizDto } from '@quiz-factory/shared';
import type { EditorialQuizStatus, Quiz } from '../types/models';
import { http } from './http';
import { toQuiz } from './mappers';

/** Клиент модуля `quizzes` (Этапы 5–6). */

/** `POST /quizzes/:id/retry` — перезапуск упавшего подэтапа. */
export async function retryQuiz(quizId: string): Promise<Quiz> {
  const { data } = await http.post<QuizDto>(`/quizzes/${quizId}/retry`);
  return toQuiz(data);
}

/** `PATCH /quizzes/:id/status` — draft → in_review → ready. */
export async function updateQuizStatus(quizId: string, status: EditorialQuizStatus): Promise<Quiz> {
  const { data } = await http.patch<QuizDto>(`/quizzes/${quizId}/status`, { status });
  return toQuiz(data);
}

/** `POST /quizzes/:id/regenerate` — только недостающие вопросы, `is_verified` защищены. */
export async function regenerateQuiz(quizId: string): Promise<Quiz> {
  const { data } = await http.post<QuizDto>(`/quizzes/${quizId}/regenerate`);
  return toQuiz(data);
}
