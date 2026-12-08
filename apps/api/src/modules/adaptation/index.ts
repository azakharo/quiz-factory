import type { FastifyInstance } from 'fastify';

/**
 * Модуль `adaptation` — профиль адаптации + журнал (ADR §3.4).
 *
 * Эндпоинты (Этап 8):
 *   GET   /adaptation
 *   PATCH /adaptation
 *   GET   /adaptation/logs
 *
 * На Этапе 2 модуль только регистрирует префикс.
 */
export async function adaptationModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      // TODO(Этап 8): подключить роуты профиля адаптации.
      void router;
    },
    { prefix: '/adaptation' },
  );
}
