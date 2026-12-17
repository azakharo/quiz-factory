/**
 * HTTP-схемы и сериализация вопросов (Этап 6).
 *
 * Date → ISO string на границе API. `options` и `archetypeWeights` — JSONB,
 * поэтому в ответе приводим их к конкретным JSON-типам.
 */

import { Type, type Static } from '@sinclair/typebox';
import { enumSchema } from '../../db/enum-schema.js';
import { difficultyEnum, type Question } from '../../db/schema.js';

const DifficultySchema = enumSchema(difficultyEnum.enumValues);

export const QuestionSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  quizId: Type.String({ format: 'uuid' }),
  text: Type.String(),
  options: Type.Array(Type.String()),
  correctOption: Type.Union([Type.Integer(), Type.Null()]),
  archetypeWeights: Type.Union([
    Type.Array(Type.Record(Type.String(), Type.Number())),
    Type.Null(),
  ]),
  difficulty: DifficultySchema,
  mediaUrl: Type.Union([Type.String(), Type.Null()]),
  explanation: Type.Union([Type.String(), Type.Null()]),
  sourceMaterialId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  sourceQuote: Type.Union([Type.String(), Type.Null()]),
  sourceDeeplink: Type.Union([Type.String(), Type.Null()]),
  isVerified: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

/** Тело `PATCH /questions/:id` — все поля опциональны, хотя бы одно. */
export const UpdateQuestionBody = Type.Partial(
  Type.Object({
    text: Type.String({ minLength: 1 }),
    options: Type.Array(Type.String({ minLength: 1 }), { minItems: 2 }),
    correctOption: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
    explanation: Type.Union([Type.String(), Type.Null()]),
    mediaUrl: Type.Union([Type.String(), Type.Null()]),
    difficulty: DifficultySchema,
  }),
  { minProperties: 1 },
);

// Статический контроль дрейфа: tsc ломается, если схема и сериализатор разошлись.
export type QuestionDto = Static<typeof QuestionSchema>;

/** JSON-совместимый вид вопроса для ответа API. */
export function serializeQuestion(question: Question): QuestionDto {
  return {
    id: question.id,
    quizId: question.quizId,
    text: question.text,
    options: (question.options ?? []) as string[],
    correctOption: question.correctOption,
    archetypeWeights: (question.archetypeWeights ?? null) as Record<string, number>[] | null,
    difficulty: question.difficulty,
    mediaUrl: question.mediaUrl,
    explanation: question.explanation,
    sourceMaterialId: question.sourceMaterialId,
    sourceQuote: question.sourceQuote,
    sourceDeeplink: question.sourceDeeplink,
    isVerified: question.isVerified,
    createdAt: question.createdAt.toISOString(),
    updatedAt: question.updatedAt.toISOString(),
  };
}
