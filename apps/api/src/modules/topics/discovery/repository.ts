/**
 * Запросы к темам и материалам (read-side) — чтение из PostgreSQL.
 *
 * Используется эндпойнтами модуля `topics`. Вынесен отдельно от
 * discovery-сервиса (write-side), чтобы роуты не зависели от HTTP-клиентов.
 */

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { sourceMaterials, topics } from '../../../db/schema.js';

/** Тема с обоснованием популярности (для детального эндпойнта). */
export interface TopicWithPopularity {
  id: string;
  title: string;
  subreddit: string;
  upvotes: number;
  comments: number;
  postUrl: string;
  hoursAgo: number;
  trendScore: number;
  imageUrl: string | null;
  discoveredAt: Date;
  /** Человекочитаемое обоснование, почему тема популярна (PRD §4.1). */
  popularityExplanation: string;
}

/** Список тем, отсортированный по убыванию trend_score. */
export async function listTopics(): Promise<TopicWithPopularity[]> {
  const rows = await db.select().from(topics).orderBy(topics.trendScore);
  // Drizzle orderBy по умолчанию ASC; переворачиваем для DESC.
  const sorted = [...rows].sort((a, b) => b.trendScore - a.trendScore);
  return sorted.map(toTopicWithPopularity);
}

/** Одна тема по id. */
export async function getTopicById(id: string): Promise<TopicWithPopularity | null> {
  const rows = await db.select().from(topics).where(eq(topics.id, id)).limit(1);
  const row = rows[0];
  return row ? toTopicWithPopularity(row) : null;
}

/** Материалы темы (текстовые фрагменты + изображения). */
export async function listMaterialsByTopic(topicId: string) {
  return db
    .select()
    .from(sourceMaterials)
    .where(eq(sourceMaterials.topicId, topicId))
    .orderBy(sourceMaterials.createdAt);
}

function toTopicWithPopularity(row: typeof topics.$inferSelect): TopicWithPopularity {
  return {
    ...row,
    popularityExplanation: buildPopularityExplanation(row),
  };
}

/**
 * Человекочитаемое объяснение популярности (PRD §4.1: «отображается
 * прозрачное объяснение, почему она считается популярной (метрики
 * активности, источник, время публикации)»).
 */
function buildPopularityExplanation(row: typeof topics.$inferSelect): string {
  const ageWord = row.hoursAgo === 1 ? 'час назад' : row.hoursAgo < 5 ? 'часа назад' : 'часов назад';
  return (
    `Тема из ${row.subreddit}: ${row.upvotes} апвоутов и ${row.comments} комментариев ` +
    `за ~${row.hoursAgo} ${ageWord}. Trend Score = ${row.trendScore} ` +
    `(формула: (Up*0.6 + Comments*1.5) / max(1, HoursAgo)). ` +
    `Источник: ${row.postUrl}`
  );
}
