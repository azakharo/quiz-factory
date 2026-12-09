/**
 * HTTP-схемы и сериализация опросников (Этап 5).
 *
 * Используются в роутах `POST/GET /topics/:id/quizzes` (поллинг прогресса)
 * и `POST /quizzes/:id/retry`. Date → ISO string на границе API.
 */

import { Type } from '@sinclair/typebox';
import type { Quiz } from '../../db/schema.js';

const QuizFormatSchema = Type.Union([
  Type.Literal('fact_quiz'),
  Type.Literal('visual_guess'),
  Type.Literal('true_false'),
  Type.Literal('deep_lore'),
  Type.Literal('archetype_test'),
]);

const QuizMechanicSchema = Type.Union([
  Type.Literal('single_choice'),
  Type.Literal('media_guess'),
  Type.Literal('personality_match'),
]);

const QuizStatusSchema = Type.Union([
  Type.Literal('generating'),
  Type.Literal('error'),
  Type.Literal('draft'),
  Type.Literal('in_review'),
  Type.Literal('ready'),
]);

const GenerationStageSchema = Type.Union([
  Type.Literal('fetching_context'),
  Type.Literal('llm_generating'),
  Type.Literal('validating_media'),
  Type.Literal('saving'),
]);

export const QuizSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  topicId: Type.String({ format: 'uuid' }),
  format: QuizFormatSchema,
  mechanic: QuizMechanicSchema,
  status: QuizStatusSchema,
  generationStage: Type.Union([GenerationStageSchema, Type.Null()]),
  failedStage: Type.Union([GenerationStageSchema, Type.Null()]),
  errorMessage: Type.Union([Type.String(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

/** JSON-совместимый вид опросника для ответа API. */
export function serializeQuiz(quiz: Quiz) {
  return {
    id: quiz.id,
    topicId: quiz.topicId,
    format: quiz.format,
    mechanic: quiz.mechanic,
    status: quiz.status,
    generationStage: quiz.generationStage,
    failedStage: quiz.failedStage,
    errorMessage: quiz.errorMessage,
    createdAt: quiz.createdAt.toISOString(),
    updatedAt: quiz.updatedAt.toISOString(),
  };
}
