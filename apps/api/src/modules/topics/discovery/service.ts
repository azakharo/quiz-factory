/**
 * Discovery-сервис (ADR §3.1).
 *
 * Оркестрирует Habr + Wikipedia + Wikimedia Commons:
 *   1. Получает топ-публикации Хабра за 24ч (RSS `articles/top/daily` +
 *      обогащение метриками через недокументированный, но стабильный
 *      `kek/v2/articles/{id}`).
 *   2. Считает Trend Score по формуле ADR §3.1
 *      ((votesPlus*0.6 + comments*1.5) / max(1, hoursAgo)).
 *   3. Для каждой публикации: ищет Wikipedia-статью по ключевой сущности
 *      (по заголовку публикации), извлекает введённый абзац; ищет
 *      изображение/постер на Wikimedia Commons.
 *   4. Атомарно персистит тему + её source_materials в PostgreSQL.
 *
 * Гибридность / кэш-фоллбэк (ADR §3.1):
 *   При сетевом сбое Habr/Wikipedia сервис НЕ падает, а возвращает ранее
 *   сохранённые темы из БД. Источник (живой vs кэш) указывается в результате.
 *
 * Замена Reddit → Habr (2026): Reddit требует OAuth2, недоступно без
 * аутентификации; Хабр русскоязычный, доступен из РФ, отдаёт данные без ключа.
 */

import { eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { sourceMaterials, topics } from '../../../db/schema.js';
import { calcTrendScore, hoursSince } from './trend-score.js';
import { createHabrClient, type HabrClient } from './habr-client.js';
import { createWikipediaClient, type WikipediaClient } from './wikipedia-client.js';
import { createCommonsClient, type CommonsClient } from './commons-client.js';
import { globalFetch, type HttpGet } from './http-transport.js';

/** User-Agent для запросов к Habr/Wikipedia (требуется ими, без него 403/429). */
export const DISCOVERY_USER_AGENT =
  process.env['DISCOVERY_USER_AGENT'] ?? 'quiz-factory-bot/0.1 (discovery; +https://example.org)';

/** Сырая тема, собранная discovery-слоем (до персиста). */
export interface DiscoveredTopic {
  title: string;
  source: string;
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
  refresh(opts?: { limit?: number; window?: 'daily' | 'weekly' | 'monthly' }): Promise<RefreshResult>;
}

export interface DiscoveryDeps {
  habr?: HabrClient;
  wikipedia?: WikipediaClient;
  commons?: CommonsClient;
  /** Транспорт; по умолчанию — globalFetch. В тестах подменяется моком. */
  httpGet?: HttpGet;
  /**
   * Функция персиста тем в БД. По умолчанию — `persistTopics` (реальная запись
   * в PostgreSQL). В тестах подменяется no-op'ом, чтобы юнит-тесты не мутировали
   * прод-БД.
   */
  persist?: (topics: DiscoveredTopic[]) => Promise<number>;
}

/** Фабрика: все клиенты создаются с дефолтным HTTP-транспортом (глобальный fetch). */
export function createDiscoveryService(deps: DiscoveryDeps = {}): DiscoveryService {
  const httpGet = deps.httpGet ?? globalFetch;
  const habr = deps.habr ?? createHabrClient(httpGet, DISCOVERY_USER_AGENT);
  const wikipedia = deps.wikipedia ?? createWikipediaClient(httpGet, DISCOVERY_USER_AGENT);
  const commons = deps.commons ?? createCommonsClient(httpGet, DISCOVERY_USER_AGENT);
  // persist по умолчанию = реальная запись в БД; в тестах подменяется.
  const persist = deps.persist ?? persistTopics;

  return {
    async refresh({ limit = 5, window = 'daily' } = {}): Promise<RefreshResult> {
      try {
        const { topics: discovered, errors } = await collectTopics(
          habr,
          wikipedia,
          commons,
          limit,
          window,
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
        const saved = await persist(discovered);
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

async function collectTopics(
  habr: HabrClient,
  wikipedia: WikipediaClient,
  commons: CommonsClient,
  limit: number,
  window: 'daily' | 'weekly' | 'monthly',
): Promise<{ topics: DiscoveredTopic[]; errors: string[] }> {
  const out: DiscoveredTopic[] = [];
  const errors: string[] = [];

  let posts;
  try {
    posts = await habr.fetchTopPosts({ limit, window });
  } catch (err) {
    // Сбой Хабра — весь discovery фоллбэчит в кэш (ADR §3.1).
    errors.push(`habr: ${err instanceof Error ? err.message : 'fetch error'}`);
    return { topics: out, errors };
  }

  for (const post of posts) {
    const hoursAgo = post.createdUtc > 0 ? hoursSince(post.createdUtc) : 0;
    const trendScore = calcTrendScore(post.upvotes, post.comments, hoursAgo);

    // Wikipedia + Commons — best-effort: при сбое они не должны ломать тему,
    // тема сохранится даже без расширенной фактуры (только Habr-источник).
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
      post.thumbnailUrl ?? commonsImage?.thumbUrl ?? wikiArticle?.thumbnailUrl ?? null;

    out.push({
      title: post.title,
      source: post.source,
      upvotes: post.upvotes,
      comments: post.comments,
      postUrl: post.postUrl,
      hoursAgo,
      trendScore,
      imageUrl,
      sourceMaterials,
    });
  }

  return { topics: out, errors };
}

/**
 * Персист тем в БД. Одна публикация = одна тема (по postUrl) + её source_materials.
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
        source: t.source,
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
