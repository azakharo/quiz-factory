import type { FastifyInstance } from 'fastify';

/**
 * Модуль `attempts` — прохождения, streak-логика, расчёт результата (ADR §3.4).
 *
 * Эндпоинты (Этап 7):
 *   POST /quizzes/:id/attempts
 *   POST /attempts/:id/answer
 *   GET  /attempts/:id
 *
 * На Этапе 2 модуль только регистрирует префикс.
 */
export async function attemptsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      // TODO(Этап 7): подключить роуты прохождений.
      void router;
    },
    { prefix: '/attempts' },
  );
}
