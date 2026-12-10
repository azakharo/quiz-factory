/**
 * HTTP-схема и сериализация темы (Этап 3).
 *
 * Вынесено из `index.ts`, потому что тема нужна в ответах нескольких
 * модулей (topics, player, attempts review): дублировать схему нельзя.
 */

import { Type } from '@sinclair/typebox';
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

/** Сериализация темы в JSON-совместимый вид (Date → ISO string). */
export function serializeTopic(t: TopicWithPopularity) {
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
