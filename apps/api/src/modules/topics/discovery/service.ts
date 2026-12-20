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

import { createHash } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { env } from '../../../config/env.js';
import { db } from '../../../db/client.js';
import { sourceMaterials, topics, type SourceMaterial, type Topic } from '../../../db/schema.js';
import { calcTrendScore, hoursSince } from './trend-score.js';
import {
  createHabrClient,
  extractArticleId,
  type HabrClient,
  type HabrMetrics,
} from './habr-client.js';
import { createWikipediaClient, type WikipediaClient } from './wikipedia-client.js';
import { createCommonsClient, type CommonsClient } from './commons-client.js';
import { globalFetch, type HttpGet } from './http-transport.js';

/** User-Agent для запросов к Habr/Wikipedia (требуется ими, без него 403/429). */
export const DISCOVERY_USER_AGENT = env.discoveryUserAgent;

/** Сырая тема, собранная discovery-слоем (до персиста). */
export type DiscoveredTopic = Omit<Topic, 'id' | 'discoveredAt'> & {
  sourceMaterials: Array<
    Pick<SourceMaterial, 'kind' | 'content' | 'sourceUrl'> &
      Partial<Pick<SourceMaterial, 'imageUrl' | 'license'>>
  >;
};

export interface RefreshResult {
  /** Сколько новых тем было реально сохранено в БД. */
  saved: number;
  /** Сколько уже существующих тем обновлено и/или дополнено материалами. */
  updated: number;
  /** Источник данных: `live` (живой парсинг) или `cache` (фоллбэк в БД при сбое). */
  source: 'live' | 'cache';
  /** Если произошёл фолбэк — краткое описание причины (для лога/диагностики). */
  fallbackReason?: string;
}

/** Результат персиста: новые темы vs обновлённые существующие. */
export interface PersistResult {
  created: number;
  updated: number;
  /** id тем, затронутых текущим refresh (их материалы уже свежие). */
  touchedTopicIds?: string[];
}

export interface DiscoveryService {
  /** Собрать темы из внешних источников и сохранить их в БД. */
  refresh(opts?: {
    limit?: number;
    window?: 'daily' | 'weekly' | 'monthly';
  }): Promise<RefreshResult>;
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
  persist?: (topics: DiscoveredTopic[]) => Promise<PersistResult>;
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
        const { topics: discovered, errors } = await collectDiscoveredTopics(
          habr,
          wikipedia,
          commons,
          limit,
          window,
          httpGet,
        );
        if (discovered.length === 0) {
          // Живой парсинг ничего не вернул — фоллбэк. Если при этом были
          // ошибки внешних источников, укажем их в причине (диагностика ADR §3.1).
          const reason =
            errors.length > 0
              ? `all sources failed: ${errors.join('; ')}`
              : 'no live topics returned';
          return { saved: 0, updated: 0, source: 'cache', fallbackReason: reason };
        }
        const { created, updated, touchedTopicIds } = await persist(discovered);
        // Добор фактуры для тем, которые уже есть в БД, но выпали из текущего
        // top-фида (иначе они навсегда останутся без source_materials).
        // Темы, только что полученные из live-фида, пропускаем: их материалы
        // и дедуп картинок уже собраны в collectDiscoveredTopics.
        const backfilled = await backfillMissingMaterials(
          habr,
          httpGet,
          new Set(touchedTopicIds ?? []),
        );
        return { saved: created, updated: updated + backfilled, source: 'live' };
      } catch (err) {
        // Фоллбэк: при сетевом сбое просто не сохраняем ничего и возвращаем
        // флаг cache — эндпойнт отдаст ранее сохранённые темы из БД.
        return {
          saved: 0,
          updated: 0,
          source: 'cache',
          fallbackReason: err instanceof Error ? err.message : 'unknown discovery error',
        };
      }
    },
  };
}

export async function collectDiscoveredTopics(
  habr: HabrClient,
  wikipedia: WikipediaClient,
  commons: CommonsClient,
  limit: number,
  window: 'daily' | 'weekly' | 'monthly',
  /** Если передан — изображения дополнительно дедуплицируются по содержимому. */
  httpGet?: HttpGet,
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

  const collected = await Promise.all(
    posts.map(async (post): Promise<DiscoveredTopic> => {
      const hoursAgo = post.createdUtc > 0 ? hoursSince(post.createdUtc) : 0;
      const trendScore = calcTrendScore(post.upvotes, post.comments, hoursAgo);

      // Основной источник фактуры — тело статьи Хабра (ADR §3.1).
      const paragraphs = htmlToParagraphs(post.textHtml);
      const sourceMaterials: DiscoveredTopic['sourceMaterials'] = paragraphs.map((content) => ({
        kind: 'text' as const,
        content,
        sourceUrl: post.postUrl,
      }));
      // В статье Хабра обычно несколько иллюстраций; одной lead-картинки мало:
      // visual_guess-опроснику нужен свой образ на каждый вопрос.
      const habrImages = await uniqueImageUrlsByContent(
        collectHabrImages(post.textHtml, post.thumbnailUrl),
        httpGet,
      );
      for (const [index, imageUrl] of habrImages.entries()) {
        sourceMaterials.push({
          kind: 'image',
          content: `Иллюстрация ${index + 1} к статье «${post.title}» (Хабр).`,
          sourceUrl: post.postUrl,
          imageUrl,
          license: 'Habr',
        });
      }

      // Wikipedia/Commons — вторичные, best-effort. Не дёргаем Wikipedia, если
      // текст уже есть из Хабра, и не дёргаем Commons, если картинка уже есть.
      let wikiArticle: Awaited<ReturnType<WikipediaClient['fetchArticle']>> = null;
      if (paragraphs.length === 0) {
        try {
          wikiArticle = await wikipedia.fetchArticle(post.title);
        } catch {
          wikiArticle = null;
        }
        if (wikiArticle?.introExtract) {
          sourceMaterials.push({
            kind: 'text',
            content: wikiArticle.introExtract.split('\n')[0] ?? wikiArticle.introExtract,
            sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiArticle.key)}`,
          });
        }
      }

      let commonsImage: Awaited<ReturnType<CommonsClient['searchImage']>> = null;
      if (!post.thumbnailUrl) {
        try {
          commonsImage = await commons.searchImage(post.title);
        } catch {
          commonsImage = null;
        }
        if (commonsImage) {
          sourceMaterials.push({
            kind: 'image',
            content: commonsImage.title
              ? `Изображение: ${commonsImage.title}`
              : 'Изображение из Wikimedia Commons',
            sourceUrl:
              commonsImage.descriptionUrl ??
              `https://commons.wikimedia.org/wiki/${commonsImage.title}`,
            imageUrl: commonsImage.thumbUrl,
            license: commonsImage.license,
          });
        }
      }

      if (!post.thumbnailUrl && wikiArticle?.thumbnailUrl) {
        sourceMaterials.push({
          kind: 'image',
          content: `Изображение статьи «${wikiArticle.title}» (Wikipedia).`,
          sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiArticle.key)}`,
          imageUrl: wikiArticle.thumbnailUrl,
          license: 'Wikipedia thumbnail',
        });
      }

      const imageUrl =
        post.thumbnailUrl ?? commonsImage?.thumbUrl ?? wikiArticle?.thumbnailUrl ?? null;

      return {
        title: post.title,
        source: post.source,
        upvotes: post.upvotes,
        comments: post.comments,
        postUrl: post.postUrl,
        hoursAgo,
        trendScore,
        imageUrl,
        sourceMaterials,
      };
    }),
  );
  out.push(...collected);

  return { topics: out, errors };
}

/**
 * Добирает source_materials для тем, у которых их нет.
 *
 * Материалы берутся из тела статьи Хабра по id из `postUrl` (kek/v2) — нужно
 * для тем, которые уже сохранены, но выпали из текущего top-фида.
 */
async function backfillMissingMaterials(
  habr: HabrClient,
  httpGet: HttpGet,
  /** Темы, уже обновлённые текущим refresh — их не трогаем повторно. */
  skipTopicIds: Set<string> = new Set(),
): Promise<number> {
  if (!habr.fetchMetrics) return 0;

  const rows = await db
    .select({ id: topics.id, title: topics.title, postUrl: topics.postUrl })
    .from(topics);
  let count = 0;

  for (const row of rows) {
    if (skipTopicIds.has(row.id)) continue;
    // Старые темы могли получить дубли изображений, когда Habr отдаёт один и
    // тот же файл под разными URL (lead-image и картинка в теле статьи).
    await dedupeStoredImages(row.id, httpGet);

    const existing = await db
      .select({ kind: sourceMaterials.kind })
      .from(sourceMaterials)
      .where(eq(sourceMaterials.topicId, row.id));
    const imageCount = existing.filter((m) => m.kind === 'image').length;
    // Темы с одной картинкой топ-апаем: visual_guess нужен набор разных
    // изображений, а не единственный lead-image.
    if (existing.length > 0 && imageCount >= 2) continue;

    const articleId = extractArticleId(row.postUrl);
    if (!articleId) continue;

    let metrics: HabrMetrics;
    try {
      metrics = await habr.fetchMetrics(articleId);
    } catch {
      continue;
    }

    const materials: DiscoveredTopic['sourceMaterials'] = htmlToParagraphs(metrics.textHtml).map(
      (content) => ({ kind: 'text' as const, content, sourceUrl: row.postUrl }),
    );
    const habrImages = await uniqueImageUrlsByContent(
      collectHabrImages(metrics.textHtml, metrics.thumbnailUrl),
      httpGet,
    );
    for (const [index, imageUrl] of habrImages.entries()) {
      materials.push({
        kind: 'image',
        content: `Иллюстрация ${index + 1} к статье «${row.title}» (Хабр).`,
        sourceUrl: row.postUrl,
        imageUrl,
        license: 'Habr',
      });
    }
    if (materials.length === 0) continue;

    const hoursAgo = metrics.createdUtc > 0 ? hoursSince(metrics.createdUtc) : 0;
    await db
      .update(topics)
      .set({
        upvotes: metrics.upvotes,
        comments: metrics.comments,
        hoursAgo,
        trendScore: calcTrendScore(metrics.upvotes, metrics.comments, hoursAgo),
        ...(metrics.thumbnailUrl ? { imageUrl: metrics.thumbnailUrl } : {}),
      })
      .where(eq(topics.id, row.id));
    await backfillMaterials(row.id, materials);
    count++;
  }
  return count;
}

/**
 * Удаляет уже сохранённые изображения темы, совпадающие по содержимому.
 *
 * Habr отдаёт один и тот же файл под разными URL (например, lead-image из
 * `kek/v2` и иллюстрация из тела статьи), поэтому сравнение по URL не ловит
 * дубли. Сеть недоступна — дубли не трогаем.
 */
async function dedupeStoredImages(topicId: string, httpGet: HttpGet): Promise<void> {
  const rows = await db
    .select({ id: sourceMaterials.id, imageUrl: sourceMaterials.imageUrl })
    .from(sourceMaterials)
    .where(and(eq(sourceMaterials.topicId, topicId), eq(sourceMaterials.kind, 'image')));

  const withUrl: Array<{ id: string; imageUrl: string }> = [];
  for (const row of rows) {
    if (row.imageUrl) withUrl.push({ id: row.id, imageUrl: row.imageUrl });
  }
  if (withUrl.length < 2) return;

  const kept = new Set(
    await uniqueImageUrlsByContent(
      withUrl.map((row) => row.imageUrl),
      httpGet,
    ),
  );
  const staleIds = withUrl.filter((row) => !kept.has(row.imageUrl)).map((row) => row.id);
  if (staleIds.length === 0) return;

  await db.delete(sourceMaterials).where(inArray(sourceMaterials.id, staleIds));
}

/**
 * Кэш SHA-256 скачанных изображений по транспорту. URL картинок Хабра
 * стабильны, поэтому повторный refresh не должен заново скачивать те же файлы
 * ради дедупа. WeakMap — чтобы кэши разных транспортов (тесты) не смешивались.
 */
const imageHashCaches = new WeakMap<HttpGet, Map<string, string>>();
const IMAGE_HASH_CACHE_LIMIT = 1000;

function hashCacheFor(httpGet: HttpGet): Map<string, string> {
  let cache = imageHashCaches.get(httpGet);
  if (!cache) {
    cache = new Map<string, string>();
    imageHashCaches.set(httpGet, cache);
  }
  return cache;
}

/** SHA-256 тела изображения; `null`, если скачать не удалось. */
async function imageContentHash(url: string, httpGet: HttpGet): Promise<string | null> {
  const cache = hashCacheFor(httpGet);
  const cached = cache.get(url);
  if (cached) return cached;
  try {
    const res = await httpGet(url, { headers: { 'User-Agent': DISCOVERY_USER_AGENT } });
    if (!res.ok || !res.arrayBuffer) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (cache.size >= IMAGE_HASH_CACHE_LIMIT) cache.clear();
    cache.set(url, hash);
    return hash;
  } catch {
    return null;
  }
}

/**
 * Дедуплицирует URL изображений по содержимому, сохраняя порядок.
 *
 * Без транспорта (или при сбое скачивания) URL остаются как есть — дедуп
 * best-effort и не должен ломать discovery.
 */
async function uniqueImageUrlsByContent(urls: string[], httpGet?: HttpGet): Promise<string[]> {
  if (!httpGet || urls.length < 2) return urls;

  const entries = await Promise.all(
    urls.map(async (url) => ({ url, hash: await imageContentHash(url, httpGet) })),
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const { url, hash } of entries) {
    if (hash) {
      if (seen.has(hash)) continue;
      seen.add(hash);
    }
    out.push(url);
  }
  return out;
}

/**
 * Персист тем в БД. Одна публикация = одна тема (по postUrl) + её source_materials.
 *
 * Upsert/backfill: если тема с таким `postUrl` уже есть, обновляем метрики
 * (upvotes/comments/hoursAgo/trendScore/imageUrl) и добираем недостающие
 * материалы — повторный refresh не плодит дубли, но и не оставляет старые
 * темы без фактуры.
 */
export async function persistTopics(discovered: DiscoveredTopic[]): Promise<PersistResult> {
  let created = 0;
  let updated = 0;
  const touchedTopicIds: string[] = [];
  for (const t of discovered) {
    const existing = await db
      .select({ id: topics.id })
      .from(topics)
      .where(eq(topics.postUrl, t.postUrl))
      .limit(1);
    const existingId = existing[0]?.id;

    if (existingId) {
      await db
        .update(topics)
        .set({
          upvotes: t.upvotes,
          comments: t.comments,
          hoursAgo: t.hoursAgo,
          trendScore: t.trendScore,
          imageUrl: t.imageUrl,
        })
        .where(eq(topics.id, existingId));
      await backfillMaterials(existingId, t.sourceMaterials);
      touchedTopicIds.push(existingId);
      updated++;
      continue;
    }

    const [row] = await db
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
    if (!row) continue;

    await backfillMaterials(row.id, t.sourceMaterials);
    touchedTopicIds.push(row.id);
    created++;
  }
  return { created, updated, touchedTopicIds };
}

/** Вставляет материалы темы, пропуская уже существующие (по content и imageUrl). */
async function backfillMaterials(
  topicId: string,
  materials: DiscoveredTopic['sourceMaterials'],
): Promise<void> {
  if (materials.length === 0) return;

  const existing = await db
    .select({ content: sourceMaterials.content, imageUrl: sourceMaterials.imageUrl })
    .from(sourceMaterials)
    .where(eq(sourceMaterials.topicId, topicId));
  const seenContent = new Set(existing.map((r) => r.content));
  const seenImages = new Set(existing.map((r) => r.imageUrl).filter((url) => url !== null));
  const toInsert = materials.filter(
    (m) => !seenContent.has(m.content) && !(m.imageUrl && seenImages.has(m.imageUrl)),
  );
  if (toInsert.length === 0) return;

  await db.insert(sourceMaterials).values(
    toInsert.map((m) => ({
      topicId,
      kind: m.kind,
      content: m.content,
      sourceUrl: m.sourceUrl,
      imageUrl: m.imageUrl ?? null,
      license: m.license ?? null,
    })),
  );
}

/**
 * Разбивает HTML тела статьи Хабра на текстовые абзацы для source_materials.
 *
 * Теги снимаются, HTML-сущности раскодируются, короткие/пустые блоки
 * отбрасываются; количество ограничено, чтобы не заливать в промпт всю статью.
 */
export function htmlToParagraphs(html: string | null, limit = 8): string[] {
  if (!html) return [];
  const blocks = html.split(/<\/p\s*>|<br\s*\/?>|<\/h[1-6]\s*>|<\/li\s*>/i);
  const out: string[] = [];
  for (const block of blocks) {
    const text = decodeHtmlEntities(block.replace(/<[^>]*>/g, ' '))
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .trim();
    if (text.length >= 40) out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Достаёт URL изображений из HTML тела статьи Хабра (порядок сохраняется).
 *
 * Lead-картинка идёт первой: она же используется как обложка темы. Дубликаты
 * и относительные/data-URL отбрасываются, количество ограничено — в
 * `source_materials` нужен набор иллюстраций, а не вся галерея статьи.
 */
export function collectHabrImages(
  html: string | null,
  thumbnailUrl: string | null,
  limit = 6,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (url: string | null) => {
    if (!url) return;
    const decoded = decodeHtmlEntities(url).trim();
    if (!/^https?:\/\//i.test(decoded) || seen.has(decoded)) return;
    seen.add(decoded);
    out.push(decoded);
  };
  push(thumbnailUrl);
  if (html) {
    const imgRe = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let match: RegExpExecArray | null;
    while ((match = imgRe.exec(html)) !== null) {
      push(match[1] ?? match[2] ?? null);
      if (out.length >= limit) break;
    }
  }
  return out.slice(0, limit);
}

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&laquo;': '«',
    '&raquo;': '»',
    '&mdash;': '—',
    '&ndash;': '–',
    '&hellip;': '…',
  };
  let result = input;
  for (const [entity, char] of Object.entries(named)) {
    result = result.split(entity).join(char);
  }
  return result
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)));
}
