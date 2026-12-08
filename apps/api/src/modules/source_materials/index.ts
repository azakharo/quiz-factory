import type { FastifyInstance } from 'fastify';

/**
 * Модуль `source_materials` — доступ к собранной фактуре темы (ADR §3.3).
 *
 * Эндпоинты реализуются через модуль `topics` на Этапе 3
 * (GET /topics/:id/materials). Здесь зарезервирован отдельный модуль для
 * будущих операций над материалами (например, ручное добавление).
 */
export async function sourceMaterialsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      // TODO(Этап 3): подключить роуты материалов.
      void router;
    },
    { prefix: '/materials' },
  );
}
