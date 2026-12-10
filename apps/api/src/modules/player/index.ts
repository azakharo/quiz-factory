import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import {
  drizzlePlayerCatalogRepository,
  drizzlePlayerQuizContextRepository,
} from './repository.js';
import { createPlayerCatalogService, createPlayerQuizContextService } from './service.js';
import {
  PlayerCatalogSchema,
  PlayerQuizContextSchema,
  serializePlayerCatalog,
  serializePlayerQuizContext,
} from './schema.js';

const ErrorShape = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

const IdParams = Type.Object({ id: Type.String({ format: 'uuid' }) });

/**
 * Модуль `player` — читающая модель плеера игрока (Этап 11).
 *
 * Эндпоинты:
 *   GET /player/catalog     — темы с играбельными опросниками и счётчики.
 *   GET /player/quizzes/:id — опросник, тема, число вопросов и `canPlay`.
 *
 * Каталог отдаётся одним запросом: клиент не собирает его из N тем, а
 * правило «что играбельно» живёт на сервере (PRD §4.3).
 */
export async function playerModule(app: FastifyInstance): Promise<void> {
  const catalogService = createPlayerCatalogService(drizzlePlayerCatalogRepository);
  const contextService = createPlayerQuizContextService(drizzlePlayerQuizContextRepository);

  await app.register(
    async (router) => {
      const r = router.withTypeProvider<TypeBoxTypeProvider>();

      r.get('/catalog', { schema: { response: { 200: PlayerCatalogSchema } } }, async () =>
        serializePlayerCatalog(await catalogService.getCatalog()),
      );

      r.get(
        '/quizzes/:id',
        {
          schema: {
            params: IdParams,
            response: { 200: PlayerQuizContextSchema, 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const result = await contextService.getContext(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Quiz not found' } });
          }
          return serializePlayerQuizContext(result.context);
        },
      );
    },
    { prefix: '/player' },
  );
}
