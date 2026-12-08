import type { FastifyInstance } from 'fastify';

/**
 * Модуль `questions` — CRUD вопросов, верификация (ADR §3.3, §4.5).
 *
 * Эндпоинты (Этап 6):
 *   PATCH /questions/:id
 *   POST  /questions/:id/verify
 *
 * На Этапе 2 модуль только регистрирует префикс.
 */
export async function questionsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      // TODO(Этап 6): подключить роуты вопросов.
      void router;
    },
    { prefix: '/questions' },
  );
}
