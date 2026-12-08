import type { FastifyInstance } from 'fastify';

/**
 * Модуль `topics` — Discovery, расчёт trend_score, кэш (ADR §3.1).
 *
 * Эндпоинты (Этап 3):
 *   GET    /topics
 *   POST   /topics/refresh
 *   GET    /topics/:id
 *   GET    /topics/:id/materials
 *
 * На Этапе 2 модуль только регистрирует префикс — роуты подключаются на Этапе 3.
 */
export async function topicsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      // TODO(Этап 3): подключить discovery-роуты.
      void router;
    },
    { prefix: '/topics' },
  );
}
