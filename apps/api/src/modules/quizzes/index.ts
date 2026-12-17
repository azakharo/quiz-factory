import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { regenerateQuiz, retryQuizGeneration } from '../../jobs/generation/service.js';
import { getQuizById } from '../../jobs/generation/repository.js';
import { drizzleQuestionsRepository } from '../questions/repository.js';
import { QuestionSchema, serializeQuestion } from '../questions/schema.js';
import { enumSchema } from '../../db/enum-schema.js';
import { QuizSchema, serializeQuiz } from './schema.js';
import { changeQuizStatus } from './service.js';
import { EDITORIAL_QUIZ_STATUSES, type EditorialQuizStatus } from './transitions.js';

const ErrorShape = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

const EditorialStatusSchema = enumSchema(EDITORIAL_QUIZ_STATUSES);

/**
 * Модуль `quizzes` — CRUD опросников, статусы, запуск генерации, retry,
 * regenerate (ADR §3.2, §4.5).
 *
 * Эндпоинты:
 *   POST   /topics/:id/quizzes     — регистрируется в модуле `topics`
 *   GET    /topics/:id/quizzes     — регистрируется в модуле `topics`
 *   GET    /quizzes/:id            — здесь (Этап 10: карточка для редактора)
 *   GET    /quizzes/:id/questions  — здесь (Этап 10: вопросы для редактора)
 *   POST   /quizzes/:id/retry      — здесь (Этап 5)
 *   PATCH  /quizzes/:id/status     — здесь (Этап 6)
 *   POST   /quizzes/:id/regenerate — здесь (Этап 6)
 */
export async function quizzesModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();

      // GET /quizzes/:id — карточка опросника для редактора студии (Этап 10).
      r.get(
        '/:id',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 200: QuizSchema, 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const quiz = await getQuizById(req.params.id);
          if (!quiz) {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          return serializeQuiz(quiz);
        },
      );

      // GET /quizzes/:id/questions — вопросы с привязкой к источникам (PRD §4.4).
      r.get(
        '/:id/questions',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 200: Type.Array(QuestionSchema), 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const quiz = await getQuizById(req.params.id);
          if (!quiz) {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          const questions = await drizzleQuestionsRepository.listQuestionsByQuiz(req.params.id);
          return questions.map(serializeQuestion);
        },
      );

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

      // PATCH /quizzes/:id/status — переход по жизненному циклу (PRD §4.5).
      r.patch(
        '/:id/status',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            body: Type.Object({ status: EditorialStatusSchema }),
            response: {
              200: QuizSchema,
              404: ErrorShape,
              409: ErrorShape,
            },
          },
        },
        async (req, reply) => {
          const result = await changeQuizStatus(
            req.params.id,
            req.body.status as EditorialQuizStatus,
          );
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          if (result.kind === 'invalid_transition') {
            return reply
              .status(409)
              .send({ error: { code: 'INVALID_TRANSITION', message: result.message } });
          }
          return serializeQuiz(result.quiz);
        },
      );

      // POST /quizzes/:id/regenerate — перегенерация без потери is_verified.
      r.post(
        '/:id/regenerate',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: {
              202: QuizSchema,
              404: ErrorShape,
              409: ErrorShape,
            },
          },
        },
        async (req, reply) => {
          const result = await regenerateQuiz(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          if (result.kind === 'busy') {
            return reply
              .status(409)
              .send({ error: { code: 'QUIZ_BUSY', message: result.message } });
          }
          return reply.status(202).send(serializeQuiz(result.quiz));
        },
      );
    },
    { prefix: '/quizzes' },
  );
}
