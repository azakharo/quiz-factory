import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { retryQuizGeneration } from '../../jobs/generation/service.js';
import { QuizSchema, serializeQuiz } from './schema.js';

const ErrorShape = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

/**
 * Модуль `quizzes` — CRUD опросников, статусы, запуск генерации, retry,
 * regenerate (ADR §3.2, §4.5).
 *
 * Эндпоинты:
 *   POST   /topics/:id/quizzes   — регистрируется в модуле `topics`
 *   GET    /topics/:id/quizzes   — регистрируется в модуле `topics`
 *   POST   /quizzes/:id/retry    — здесь (Этап 5)
 *   GET    /quizzes/:id          — Этап 6/7
 *   PATCH  /quizzes/:id/status   — Этап 6
 *   POST   /quizzes/:id/regenerate — Этап 6
 */
export async function quizzesModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();

      // POST /quizzes/:id/retry — перезапуск конкретной упавшей джобы с failed_stage.
      r.post(
        '/:id/retry',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: {
              200: QuizSchema,
              404: ErrorShape,
              409: ErrorShape,
            },
          },
        },
        async (req, reply) => {
          const result = await retryQuizGeneration(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          if (result.kind === 'not_retryable') {
            return reply
              .status(409)
              .send({ error: { code: 'NOT_RETRYABLE', message: result.message } });
          }
          return serializeQuiz(result.quiz);
        },
      );
    },
    { prefix: '/quizzes' },
  );
}
