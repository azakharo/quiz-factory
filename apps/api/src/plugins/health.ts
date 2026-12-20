import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { pgClient } from '../db/client.js';
import { pingRedis } from '../redis/client.js';

const HealthResponseSchema = Type.Object({
  status: Type.Union([Type.Literal('ok'), Type.Literal('degraded')]),
  checks: Type.Object({
    db: Type.Union([Type.Literal('ok'), Type.Literal('down')]),
    redis: Type.Union([Type.Literal('ok'), Type.Literal('down')]),
  }),
  uptime: Type.Number(),
});

/**
 * Базовый healthcheck-эндпоинт `/health` (Этап 2).
 *
 * Проверяет подключение к PostgreSQL (ping) и Redis (ping).
 * Возвращает `ok`/`degraded` и детальные статусы по каждой зависимости.
 */
export function registerHealthRoute(app: FastifyInstance): void {
  const typedApp = app.withTypeProvider<TypeBoxTypeProvider>();

  typedApp.get(
    '/health',
    {
      // Healthcheck поллится часто: info-логи запроса/ответа только шумят.
      // Уровень warn оставляет ошибки, но убирает рутину.
      logLevel: 'warn',
      schema: { response: { 200: HealthResponseSchema } },
    },
    async () => {
      let dbOk = true;
      try {
        await pgClient`SELECT 1`;
      } catch {
        dbOk = false;
      }

      const redisOk = await pingRedis();
      const status: 'ok' | 'degraded' = dbOk && redisOk ? 'ok' : 'degraded';

      return {
        status,
        checks: {
          db: dbOk ? ('ok' as const) : ('down' as const),
          redis: redisOk ? ('ok' as const) : ('down' as const),
        },
        uptime: process.uptime(),
      };
    },
  );
}
