import type { FastifyInstance } from 'fastify';

/**
 * Модуль `quizzes` — CRUD опросников, статусы, запуск генерации, retry,
 * regenerate (ADR §3.2, §4.5).
 *
 * Эндпоинты (Этапы 5–6):
 *   POST   /topics/:id/quizzes
 *   GET    /topics/:id/quizzes
 *   GET    /quizzes/:id
 *   PATCH  /quizzes/:id/status
 *   POST   /quizzes/:id/retry
 *   POST   /quizzes/:id/regenerate
 *
 * На Этапе 2 модуль только регистрирует префикс.
 */
export async function quizzesModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      // TODO(Этап 5): подключить роуты генерации и статусов.
      void router;
    },
    { prefix: '/quizzes' },
  );
}
