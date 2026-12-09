import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { drizzleQuestionsRepository } from './repository.js';
import { createQuestionsService } from './service.js';
import { QuestionSchema, UpdateQuestionBody, serializeQuestion } from './schema.js';
import { drizzleAdaptationRepository } from '../adaptation/repository.js';
import { createEditorialAdaptationHook } from '../adaptation/auto-adapt.js';

const ErrorShape = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

/**
 * Модуль `questions` — CRUD вопросов, верификация (ADR §3.3, PRD §4.5).
 *
 * Эндпоинты (Этап 6):
 *   PATCH /questions/:id        — правка текста/опций/ответа/объяснения/медиа.
 *                                 Любая правка ставит `is_verified=true`.
 *   POST  /questions/:id/verify — явное подтверждение без изменения полей.
 *
 * Кэша на уровне вопросов нет: следующие прохождения читают актуальные данные
 * из БД, поэтому правки применяются немедленно (PRD §4.5).
 */
export async function questionsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();
      const service = createQuestionsService(drizzleQuestionsRepository, {
        onQuestionEdited: createEditorialAdaptationHook(drizzleAdaptationRepository),
      });

      // PATCH /questions/:id — правка вопроса; всегда включает защиту is_verified.
      r.patch(
        '/:id',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            body: UpdateQuestionBody,
            response: { 200: QuestionSchema, 400: ErrorShape, 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const result = await service.updateQuestion(req.params.id, req.body);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Question not found' } });
          }
          if (result.kind === 'invalid') {
            return reply
              .status(400)
              .send({ error: { code: 'INVALID_QUESTION', message: result.message } });
          }
          return serializeQuestion(result.question);
        },
      );

      // POST /questions/:id/verify — явное подтверждение факта редактором.
      r.post(
        '/:id/verify',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 200: QuestionSchema, 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const result = await service.verifyQuestion(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Question not found' } });
          }
          return serializeQuestion(result.question);
        },
      );
    },
    { prefix: '/questions' },
  );
}
