/**
 * HTTP-схемы и сериализация опросников (Этап 5).
 *
 * Используются в роутах `POST/GET /topics/:id/quizzes` (поллинг прогресса)
 * и `POST /quizzes/:id/retry`. Date → ISO string на границе API.
 */

import { Type, type Static } from '@sinclair/typebox';
import { enumSchema } from '../../db/enum-schema.js';
import {
  generationStageEnum,
  quizFormatEnum,
  quizMechanicEnum,
  quizStatusEnum,
  type Quiz,
} from '../../db/schema.js';

const QuizFormatSchema = enumSchema(quizFormatEnum.enumValues);

const QuizMechanicSchema = enumSchema(quizMechanicEnum.enumValues);

const QuizStatusSchema = enumSchema(quizStatusEnum.enumValues);

const GenerationStageSchema = enumSchema(generationStageEnum.enumValues);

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
export function serializeQuiz(quiz: Quiz): Static<typeof QuizSchema> {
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
