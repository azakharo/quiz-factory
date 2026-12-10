import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { drizzleAttemptsRepository } from './repository.js';
import { createAttemptsService } from './service.js';
import { createAttemptReviewService, drizzleAttemptReviewRepository } from './review.js';
import { AttemptReviewSchema, serializeAttemptReview } from './review-schema.js';
import {
  AnswerFeedbackResponse,
  AttemptDetailSchema,
  StartAttemptResponse,
  serializeAnswerFeedback,
  serializeAttempt,
  serializeAttemptQuestion,
} from './schema.js';

const ErrorShape = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

const IdParams = Type.Object({ id: Type.String({ format: 'uuid' }) });

const AnswerBody = Type.Object({
  questionId: Type.String({ format: 'uuid' }),
  selectedOption: Type.Integer({ minimum: 0 }),
});

/**
 * Модуль `attempts` — прохождения, streak-логика, расчёт результата (ADR §3.4).
 *
 * Эндпоинты (Этап 7):
 *   POST /quizzes/:id/attempts — старт прохождения, упорядоченный пул вопросов.
 *   POST /attempts/:id/answer  — ответ; обновляет streak и выбирает следующий
 *                                вопрос с адаптированной сложностью.
 *   GET  /attempts/:id         — детальный результат с траекторией сложности.
 */
export async function attemptsModule(app: FastifyInstance): Promise<void> {
  const service = createAttemptsService(drizzleAttemptsRepository);
  const reviewService = createAttemptReviewService(drizzleAttemptReviewRepository);

  // Старт прохождения живёт под префиксом /quizzes, т.к. привязан к опроснику.
  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();

      r.post(
        '/:id/attempts',
        {
          schema: {
            params: IdParams,
            response: {
              201: StartAttemptResponse,
              404: ErrorShape,
              409: ErrorShape,
              422: ErrorShape,
            },
          },
        },
        async (req, reply) => {
          const result = await service.startAttempt(req.params.id);
          if (result.kind === 'quiz_not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          if (result.kind === 'quiz_not_ready') {
            return reply.status(409).send({
              error: { code: 'QUIZ_NOT_READY', message: 'Quiz is not ready to play' },
            });
          }
          if (result.kind === 'no_questions') {
            return reply.status(422).send({
              error: { code: 'NO_QUESTIONS', message: 'Quiz has no questions to play' },
            });
          }
          return reply.status(201).send({
            attemptId: result.attempt.id,
            quizId: result.quiz.id,
            mechanic: result.quiz.mechanic,
            questions: result.questions.map(serializeAttemptQuestion),
          });
        },
      );
    },
    { prefix: '/quizzes' },
  );

  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();

      // POST /attempts/:id/answer — приём ответа и адаптивный выбор следующего.
      r.post(
        '/:id/answer',
        {
          schema: {
            params: IdParams,
            body: AnswerBody,
            response: {
              200: AnswerFeedbackResponse,
              400: ErrorShape,
              404: ErrorShape,
              409: ErrorShape,
            },
          },
        },
        async (req, reply) => {
          const result = await service.submitAnswer(req.params.id, req.body);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Attempt not found' } });
          }
          if (result.kind === 'already_completed') {
            return reply
              .status(409)
              .send({ error: { code: 'ATTEMPT_COMPLETED', message: 'Attempt already completed' } });
          }
          if (result.kind === 'invalid') {
            return reply
              .status(400)
              .send({ error: { code: 'INVALID_ANSWER', message: result.message } });
          }
          return serializeAnswerFeedback(result.attempt.id, result.feedback);
        },
      );

      // GET /attempts/:id — детальный результат прохождения.
      r.get(
        '/:id',
        {
          schema: {
            params: IdParams,
            response: { 200: AttemptDetailSchema, 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const result = await service.getAttempt(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Attempt not found' } });
          }
          return serializeAttempt(result.attempt, result.quiz.mechanic);
        },
      );

      // GET /attempts/:id/review — обзор завершённой попытки (Этап 11).
      r.get(
        '/:id/review',
        {
          schema: {
            params: IdParams,
            response: { 200: AttemptReviewSchema, 404: ErrorShape, 409: ErrorShape },
          },
        },
        async (req, reply) => {
          const result = await reviewService.getReview(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Attempt not found' } });
          }
          if (result.kind === 'in_progress') {
            return reply.status(409).send({
              error: { code: 'ATTEMPT_IN_PROGRESS', message: 'Attempt is still in progress' },
            });
          }
          return serializeAttemptReview(result.review);
        },
      );
    },
    { prefix: '/attempts' },
  );
}
