/**
 * HTTP-схемы и сериализация читающей модели плеера (Этап 11).
 *
 * Схемы составлены из уже существующих `TopicSchema` и `QuizSchema`:
 * контракт плеера не заводит второй набор полей для тех же сущностей.
 */

import { Type, type Static } from '@sinclair/typebox';
import { QuizSchema, serializeQuiz } from '../quizzes/schema.js';
import { serializeTopic, TopicSchema } from '../topics/schema.js';
import type { PlayerCatalog, PlayerQuizContext } from './service.js';

export const PlayerCatalogSchema = Type.Object({
  counts: Type.Object({
    topics: Type.Integer({ minimum: 0 }),
    readyQuizzes: Type.Integer({ minimum: 0 }),
  }),
  topics: Type.Array(
    Type.Object({
      topic: TopicSchema,
      quizzes: Type.Array(QuizSchema),
      readyCount: Type.Integer({ minimum: 0 }),
    }),
  ),
});

export const PlayerQuizContextSchema = Type.Object({
  quiz: QuizSchema,
  topic: TopicSchema,
  questionCount: Type.Integer({ minimum: 0 }),
  canPlay: Type.Boolean(),
});

export function serializePlayerCatalog(
  catalog: PlayerCatalog,
): Static<typeof PlayerCatalogSchema> {
  return {
    counts: catalog.counts,
    topics: catalog.topics.map(({ topic, quizzes, readyCount }) => ({
      topic: serializeTopic(topic),
      quizzes: quizzes.map(serializeQuiz),
      readyCount,
    })),
  };
}

export function serializePlayerQuizContext(
  context: PlayerQuizContext,
): Static<typeof PlayerQuizContextSchema> {
  return {
    quiz: serializeQuiz(context.quiz),
    topic: serializeTopic(context.topic),
    questionCount: context.questionCount,
    canPlay: context.canPlay,
  };
}
