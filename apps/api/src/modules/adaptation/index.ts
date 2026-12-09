import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { drizzleAdaptationRepository } from './repository.js';
import { createAdaptationService } from './service.js';
import {
  AdaptationLogsResponse,
  AdaptationProfileSchema,
  UpdateAdaptationBody,
  serializeLog,
  serializeProfile,
} from './schema.js';

/**
 * Модуль `adaptation` — профиль адаптации редактора + журнал (Этап 8,
 * ADR §3.4, PRD §4.6).
 *
 * Эндпоинты:
 *   GET   /adaptation      — активный профиль (создаёт дефолтный при первом обращении).
 *   PATCH /adaptation      — правка параметров; каждое изменение поля пишется в журнал.
 *   GET   /adaptation/logs — журнал изменений (`manual`/`auto`), новые сверху.
 *
 * Только одна активная запись: PATCH всегда применяется к активному профилю.
 */
export async function adaptationModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();
      const service = createAdaptationService(drizzleAdaptationRepository);

      // GET /adaptation — текущие сохранённые параметры.
      r.get('/', { schema: { response: { 200: AdaptationProfileSchema } } }, async () =>
        serializeProfile(await service.getProfile()),
      );

      // PATCH /adaptation — ручная правка + запись событий в adaptation_logs.
      r.patch(
        '/',
        {
          schema: {
            body: UpdateAdaptationBody,
            response: { 200: AdaptationProfileSchema },
          },
        },
        async (req) => {
          const result = await service.updateProfile(req.body);
          return serializeProfile(result.profile);
        },
      );

      // GET /adaptation/logs — журнал для «как это повлияло на систему».
      r.get(
        '/logs',
        {
          schema: {
            querystring: Type.Object({
              limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 200, default: 50 })),
            }),
            response: { 200: AdaptationLogsResponse },
          },
        },
        async (req) => {
          const logs = await service.listLogs(req.query.limit ?? 50);
          return { logs: logs.map(serializeLog) };
        },
      );
    },
    { prefix: '/adaptation' },
  );
}
