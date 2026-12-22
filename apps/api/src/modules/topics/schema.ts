/**
 * HTTP-схема и сериализация темы и её исходных материалов (Этап 3).
 *
 * `TopicSchema` вынесена из `index.ts`, потому что тема нужна в ответах
 * нескольких модулей (topics, player, attempts review). `MaterialSchema`
 * пока используется только в `topics`, но держим рядом с темой.
 */

import { Type, type Static } from '@sinclair/typebox';
import { enumSchema } from '../../db/enum-schema.js';
import { sourceMaterialKindEnum, type SourceMaterial } from '../../db/schema.js';
import type { TopicWithPopularity } from './discovery/repository.js';

export const TopicSchema = Type.Object({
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

export const MaterialSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  topicId: Type.String({ format: 'uuid' }),
  kind: enumSchema(sourceMaterialKindEnum.enumValues),
  content: Type.String(),
  sourceUrl: Type.String(),
  imageUrl: Type.Union([Type.String(), Type.Null()]),
  license: Type.Union([Type.String(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
});

/** Сериализация темы в JSON-совместимый вид (Date → ISO string). */
export function serializeTopic(t: TopicWithPopularity): Static<typeof TopicSchema> {
  return {
    ...t,
    discoveredAt: t.discoveredAt.toISOString(),
  };
}

/** Сериализация исходного материала (Date → ISO string). */
export function serializeMaterial(m: SourceMaterial): Static<typeof MaterialSchema> {
  return {
    ...m,
    createdAt: m.createdAt.toISOString(),
  };
}
