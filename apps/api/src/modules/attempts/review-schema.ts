/**
 * HTTP-схема и сериализация обзора попытки (Этап 11).
 *
 * Собрана из схем существующих сущностей: попытка, опросник, тема, вопросы.
 * Отдельный файл, чтобы не заводить цикл импортов со `schema.ts` (там лежит
 * `parseAttemptResult`).
 */

import { Type, type Static } from '@sinclair/typebox';
import { QuestionSchema, serializeQuestion } from '../questions/schema.js';
import { QuizSchema, serializeQuiz } from '../quizzes/schema.js';
import { serializeTopic, TopicSchema } from '../topics/schema.js';
import type { AttemptReview } from './review.js';
import { AttemptDetailSchema, serializeAttempt } from './schema.js';

export const AttemptReviewSchema = Type.Object({
  attempt: AttemptDetailSchema,
  quiz: QuizSchema,
  topic: TopicSchema,
  questions: Type.Array(QuestionSchema),
  relatedQuizzes: Type.Array(QuizSchema),
});

export function serializeAttemptReview(
  review: AttemptReview,
): Static<typeof AttemptReviewSchema> {
  return {
    attempt: serializeAttempt(review.attempt, review.quiz.mechanic),
    quiz: serializeQuiz(review.quiz),
    topic: serializeTopic(review.topic),
    questions: review.questions.map(serializeQuestion),
    relatedQuizzes: review.relatedQuizzes.map(serializeQuiz),
  };
}
