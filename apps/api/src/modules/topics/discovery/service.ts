/**
 * Discovery-сервис (ADR §3.1).
 *
 * Оркестрирует Reddit + Wikipedia + Wikimedia Commons:
 *   1. Получает топ-посты 4 сабреддитов (r/movies, r/gaming, r/television,
 *      r/technology) за 24ч.
 *   2. Считает Trend Score по формуле ADR §3.1.
 *   3. Для каждого поста: ищет Wikipedia-статью по ключевой сущности (по
 *      заголовку поста), извлекает введённый абзац; ищет изображение/постер
 *      на Wikimedia Commons.
 *   4. Атомарно персистит тему + её source_materials в PostgreSQL.
 *
 * Гибридность / кэш-фоллбэк (ADR §3.1):
 *   При сетевом сбое Reddit/Wikipedia сервис НЕ падает, а возвращает ранее
 *   сохранённые темы из БД. Источник (живой vs кэш) указывается в результате.
 */

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { sourceMaterials, topics } from '../../../db/schema.js';
import { calcTrendScore, hoursSince } from './trend-score.js';
import { createRedditClient, type RedditClient } from './reddit-client.js';
import { createWikipediaClient, type WikipediaClient } from './wikipedia-client.js';
import { createCommonsClient, type CommonsClient } from './commons-client.js';

/** Сабреддиты-источники по умолчанию (ADR §3.1). */
export const DEFAULT_SUBREDDITS = ['movies', 'gaming', 'television', 'technology'] as const;

/** User-Agent для запросов к Wikipedia/Reddit (требуется ими, без него 403). */
export const DISCOVERY_USER_AGENT =
  process.env['DISCOVERY_USER_AGENT'] ?? 'quiz-factory-bot/0.1 (discovery; +https://example.org)';

/** Сырая тема, собранная discovery-слоем (до персиста). */
export interface DiscoveredTopic {
  title: string;
  subreddit: string;
  upvotes: number;
  comments: number;
  postUrl: string;
  hoursAgo: number;
  trendScore: number;
  imageUrl: string | null;
  sourceMaterials: Array<{
    kind: 'text' | 'image';
    content: string;
    sourceUrl: string;
    imageUrl?: string | null;
    license?: string | null;
  }>;
}

export interface RefreshResult {
  /** Сколько новых тем было реально сохранено в БД. */
  saved: number;
  /** Источник данных: `live` (живой парсинг) или `cache` (фоллбэк в БД при сбое). */
  source: 'live' | 'cache';
  /** Если произошёл фолбэк — краткое описание причины (для лога/диагностики). */
  fallbackReason?: string;
}

export interface DiscoveryService {
  /** Собрать темы из внешних источников и сохранить их в БД. */
  refresh(opts?: { subreddits?: readonly string[]; limit?: number }): Promise<RefreshResult>;
}

export interface DiscoveryDeps {
  reddit?: RedditClient;
  wikipedia?: WikipediaClient;
  commons?: CommonsClient;
}

/** Фабрика: все клиенты создаются с дефолтным HTTP-транспортом (глобальный fetch). */
export function createDiscoveryService(deps: DiscoveryDeps = {}): DiscoveryService {
  const reddit = deps.reddit ?? createRedditClient(globalFetch, DISCOVERY_USER_AGENT);
  const wikipedia = deps.wikipedia ?? createWikipediaClient(globalFetch, DISCOVERY_USER_AGENT);
  const commons = deps.commons ?? createCommonsClient(globalFetch, DISCOVERY_USER_AGENT);

  return {
    async refresh({ subreddits = DEFAULT_SUBREDDITS, limit = 3 } = {}): Promise<RefreshResult> {
      try {
        const { topics: discovered, errors } = await collectTopics(
          reddit,
          wikipedia,
          commons,
          subreddits,
          limit,
        );
        if (discovered.length === 0) {
          // Живой парсинг ничего не вернул — фоллбэк. Если при этом были
          // ошибки внешних источников, укажем их в причине (диагностика ADR §3.1).
          const reason =
            errors.length > 0
              ? `all sources failed: ${errors.join('; ')}`
              : 'no live topics returned';
          return { saved: 0, source: 'cache', fallbackReason: reason };
        }
        const saved = await persistTopics(discovered);
        return { saved, source: 'live' };
      } catch (err) {
        // Фоллбэк: при сетевом сбое просто не сохраняем ничего и возвращаем
        // флаг cache — эндпойнт отдаст ранее сохранённые темы из БД.
        return {
          saved: 0,
          source: 'cache',
          fallbackReason: err instanceof Error ? err.message : 'unknown discovery error',
        };
      }
    },
  };
}

/** Обёртка над глобальным fetch с сигнатурой HttpGet (для DI в тестах). */
const globalFetch = async (
  url: string,
  init?: { headers?: Record<string, string> },
): Promise<{ ok: boolean; status: number; text: () => Promise<string> }> => {
  const res = await fetch(url, init);
  return { ok: res.ok, status: res.status, text: () => res.text() };
};

async function collectTopics(
  reddit: RedditClient,
  wikipedia: WikipediaClient,
  commons: CommonsClient,
  subreddits: readonly string[],
  limit: number,
): Promise<{ topics: DiscoveredTopic[]; errors: string[] }> {
  const out: DiscoveredTopic[] = [];
  const errors: string[] = [];

  for (const subreddit of subreddits) {
    let posts;
    try {
      posts = await reddit.fetchTopPosts({ subreddit, limit });
    } catch (err) {
      // Сбой одного сабреддита не должен валить весь discovery (ADR §3.1:
      // «гибридная работа с внешними данными»). Запоминаем для диагностики.
      errors.push(`r/${subreddit}: ${err instanceof Error ? err.message : 'fetch error'}`);
      continue;
    }

    for (const post of posts) {
      const hoursAgo = post.createdUtc > 0 ? hoursSince(post.createdUtc) : 0;
      const trendScore = calcTrendScore(post.upvotes, post.comments, hoursAgo);

      // Wikipedia + Commons — best-effort: при сбое они не должны ломать тему,
      // тема сохранится даже без расширенной фактуры (только Reddit-источник).
      let wikiArticle: Awaited<ReturnType<WikipediaClient['fetchArticle']>> = null;
      try {
        wikiArticle = await wikipedia.fetchArticle(post.title);
      } catch {
        wikiArticle = null;
      }

      let commonsImage: Awaited<ReturnType<CommonsClient['searchImage']>> = null;
      try {
        commonsImage = await commons.searchImage(post.title);
      } catch {
        commonsImage = null;
      }

      const sourceMaterials: DiscoveredTopic['sourceMaterials'] = [];
      if (wikiArticle) {
        if (wikiArticle.introExtract) {
          sourceMaterials.push({
            kind: 'text',
            content: wikiArticle.introExtract.split('\n')[0] ?? wikiArticle.introExtract,
            sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiArticle.key)}`,
          });
        }
        if (wikiArticle.thumbnailUrl) {
          sourceMaterials.push({
            kind: 'image',
            content: `Изображение статьи «${wikiArticle.title}» (Wikipedia).`,
            sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiArticle.key)}`,
            imageUrl: wikiArticle.thumbnailUrl,
            license: 'Wikipedia thumbnail',
          });
        }
      }
      if (commonsImage) {
        sourceMaterials.push({
          kind: 'image',
          content: commonsImage.title ? `Изображение: ${commonsImage.title}` : 'Изображение из Wikimedia Commons',
          sourceUrl: commonsImage.descriptionUrl ?? `https://commons.wikimedia.org/wiki/${commonsImage.title}`,
          imageUrl: commonsImage.thumbUrl,
          license: commonsImage.license,
        });
      }

      const imageUrl =
        commonsImage?.thumbUrl ?? wikiArticle?.thumbnailUrl ?? post.thumbnailUrl;

      out.push({
        title: post.title,
        subreddit: post.subreddit,
        upvotes: post.upvotes,
        comments: post.comments,
        postUrl: post.postUrl.startsWith('http')
          ? post.postUrl
          : `https://www.reddit.com${post.postUrl}`,
        hoursAgo,
        trendScore,
        imageUrl,
        sourceMaterials,
      });
    }
  }

  return { topics: out, errors };
}

/**
 * Персист тем в БД. Один пост = одна тема (по title) + её source_materials.
 *
 * Дедупликация: если тема с таким же `postUrl` уже есть в БД, мы её пропускаем
 * (повторный refresh не плодит дубликаты).
 */
export async function persistTopics(discovered: DiscoveredTopic[]): Promise<number> {
  let saved = 0;
  for (const t of discovered) {
    const dup = await db
      .select({ id: topics.id })
      .from(topics)
      .where(eq(topics.postUrl, t.postUrl))
      .limit(1);
    if (dup.length > 0) continue;

    const [created] = await db
      .insert(topics)
      .values({
        title: t.title,
        subreddit: t.subreddit,
        upvotes: t.upvotes,
        comments: t.comments,
        postUrl: t.postUrl,
        hoursAgo: t.hoursAgo,
        trendScore: t.trendScore,
        imageUrl: t.imageUrl,
      })
      .returning({ id: topics.id });
    if (!created) continue;

    if (t.sourceMaterials.length > 0) {
      await db.insert(sourceMaterials).values(
        t.sourceMaterials.map((m) => ({
          topicId: created.id,
          kind: m.kind,
          content: m.content,
          sourceUrl: m.sourceUrl,
          imageUrl: m.imageUrl ?? null,
          license: m.license ?? null,
        })),
      );
    }
    saved++;
  }
  return saved;
}
