import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import {
  getTopicById,
  listMaterialsByTopic,
  listTopics,
  type TopicWithPopularity,
} from './discovery/repository.js';
import { createDiscoveryService, type RefreshResult } from './discovery/service.js';
import { QuizSchema, serializeQuiz } from '../quizzes/schema.js';
import { createQuizzesForTopic } from '../../jobs/generation/service.js';
import { listQuizzesByTopic } from '../../jobs/generation/repository.js';

/**
 * Модуль `topics` — Discovery, расчёт trend_score, кэш (ADR §3.1).
 *
 * Эндпоинты (Этап 3):
 *   GET    /topics
 *   POST   /topics/refresh
 *   GET    /topics/:id
 *   GET    /topics/:id/materials
 *
 * Source materials доступны через `GET /topics/:id/materials` (модуль
 * source_materials делегирует сюда — отдельный модуль зарезервирован для
 * будущих операций над материалами).
 */

const TopicSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  title: Type.String(),
  source: Type.String(),
  upvotes: Type.Integer(),
  comments: Type.Integer(),
  postUrl: Type.String(),
  hoursAgo: Type.Integer(),
  trendScore: Type.Integer(),
  imageUrl: Type.Union([Type.String(), Type.Null()]),
  discoveredAt: Type.String({ format: 'date-time' }),
  popularityExplanation: Type.String(),
});

const MaterialSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  topicId: Type.String({ format: 'uuid' }),
  kind: Type.Union([Type.Literal('text'), Type.Literal('image')]),
  content: Type.String(),
  sourceUrl: Type.String(),
  imageUrl: Type.Union([Type.String(), Type.Null()]),
  license: Type.Union([Type.String(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
});

const RefreshResponseSchema = Type.Object({
  saved: Type.Integer(),
  updated: Type.Integer(),
  source: Type.Union([Type.Literal('live'), Type.Literal('cache')]),
  fallbackReason: Type.Optional(Type.String()),
});

export async function topicsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (inner) => {
      const r = inner.withTypeProvider<TypeBoxTypeProvider>();

      // GET /topics — список тем с метриками популярности (PRD §4.1).
      r.get('/', { schema: { response: { 200: Type.Array(TopicSchema) } } }, async () => {
        const list = await listTopics();
        return list.map(serializeTopic);
      });

      // POST /topics/refresh — обновить список тем (живой парсинг или кэш-фоллбэк).
      r.post(
        '/refresh',
        { schema: { response: { 200: RefreshResponseSchema } } },
        async (): Promise<RefreshResult> => {
          const service = createDiscoveryService();
          return service.refresh();
        },
      );

      // GET /topics/:id — детально + обоснование популярности.
      r.get(
        '/:id',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 200: TopicSchema, 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const topic = await getTopicById(req.params.id);
          if (!topic) {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Topic not found' } });
          }
          return serializeTopic(topic);
        },
      );

      // GET /topics/:id/materials — собранные материалы (PRD §4.1, ADR §3.3).
      r.get(
        '/:id/materials',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 200: Type.Array(MaterialSchema), 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const topic = await getTopicById(req.params.id);
          if (!topic) {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Topic not found' } });
          }
          const materials = await listMaterialsByTopic(req.params.id);
          return materials.map((m) => ({
            ...m,
            kind: m.kind as 'text' | 'image',
            createdAt: m.createdAt.toISOString(),
          }));
        },
      );

      // POST /topics/:id/quizzes — создать 5 опросников и 5 независимых джоб (Этап 5).
      r.post(
        '/:id/quizzes',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 201: Type.Array(QuizSchema), 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const result = await createQuizzesForTopic(req.params.id);
          if (result.kind === 'not_found') {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Topic not found' } });
          }
          return reply.status(201).send(result.quizzes.map(serializeQuiz));
        },
      );

      // GET /topics/:id/quizzes — поллинг статусов 5 опросников (Этап 5).
      r.get(
        '/:id/quizzes',
        {
          schema: {
            params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
            response: { 200: Type.Array(QuizSchema), 404: ErrorShape },
          },
        },
        async (req, reply) => {
          const topic = await getTopicById(req.params.id);
          if (!topic) {
            return reply
              .status(404)
              .send({ error: { code: 'NOT_FOUND', message: 'Topic not found' } });
          }
          const quizzes = await listQuizzesByTopic(req.params.id);
          return quizzes.map(serializeQuiz);
        },
      );
    },
    { prefix: '/topics' },
  );
}

const ErrorShape = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

/** Сериализация темы в JSON-совместимый вид (Date → ISO string). */
function serializeTopic(t: TopicWithPopularity) {
  return {
    id: t.id,
    title: t.title,
    source: t.source,
    upvotes: t.upvotes,
    comments: t.comments,
    postUrl: t.postUrl,
    hoursAgo: t.hoursAgo,
    trendScore: t.trendScore,
    imageUrl: t.imageUrl,
    discoveredAt: t.discoveredAt.toISOString(),
    popularityExplanation: t.popularityExplanation,
  };
}
