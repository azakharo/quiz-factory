/**
 * Habr-клиент (ADR §3.1): топ-публикации за 24ч из открытых источников Хабра.
 *
 * Замена Reddit (требует OAuth2, недоступно без аутентификации). Хабр
 * русскоязычный, доступен из РФ, отдаёт данные без ключа.
 *
 * Двухшаговая стратегия:
 *   1. RSS-фид лучших публикаций за сутки:
 *        GET https://habr.com/ru/rss/articles/top/daily/?fl=ru&limit=N
 *      Возвращает заголовок, ссылку, дату, автора, категории (метрики НЕТ).
 *   2. JSON API kek/v2 для метрик по конкретной статье (по её id из guid):
 *        GET https://habr.com/kek/v2/articles/{id}/?fl=ru
 *      Возвращает `statistics.votesCountPlus` (≈upvotes), `commentsCount`,
 *      `timePublished` (ISO), `leadData.imageUrl`, хабы.
 *
 * Требуется осмысленный User-Agent — без него Хабр может отвечать 403/429.
 */

import type { HttpGet } from './http-transport.js';

/** Сырая публикация Хабра с метриками (после enrich через kek/v2). */
export interface RawHabrPost {
  /** id статьи (число как строка, извлекается из guid/permalink). */
  id: string;
  title: string;
  /** Хаб/категория статьи (первый хаб из `hubs[]`; аналог `subreddit`). */
  source: string;
  upvotes: number;
  comments: number;
  /** Прямой URL статьи на Хабре (без utm-параметров). */
  postUrl: string;
  /** Unix-секунды публикации (для совместимости с hoursSince). */
  createdUtc: number;
  thumbnailUrl: string | null;
  /** HTML тела статьи (основной источник текстовой фактуры для source_materials). */
  textHtml: string | null;
}

/** Параметры запроса к Хабру. */
export interface HabrFetchOptions {
  /** Лимит статей из RSS-фида (по умолчанию 5). */
  limit?: number;
  /**
   * Окно времени фида: `daily` (по умолчанию, 24ч) / `weekly` / `monthly`.
   * Соответствует пути RSS: `articles/top/{window}/`.
   */
  window?: 'daily' | 'weekly' | 'monthly';
}

export interface HabrClient {
  /** Топ-публикации за окно времени с обогащением метриками из kek/v2. */
  fetchTopPosts(opts?: HabrFetchOptions): Promise<RawHabrPost[]>;
  /** Метрики (и тело) конкретной статьи по id — для backfill старых тем. */
  fetchMetrics?: (id: string) => Promise<HabrMetrics>;
}

/** Контракт клиента метрик — можно подменить в тестах, чтобы не дёргать kek/v2. */
export interface HabrMetricsClient {
  /** Метрики статьи по её id (_votes, comments, thumbnail, hubs). */
  fetchMetrics(id: string): Promise<HabrMetrics>;
}

export interface HabrMetrics {
  upvotes: number;
  comments: number;
  thumbnailUrl: string | null;
  /** Первый хаб (категория) статьи; fallback — 'Хабр'. */
  source: string;
  createdUtc: number;
  /** HTML тела статьи; `null`, если kek/v2 не отдал текст. */
  textHtml: string | null;
}

/** Создаёт клиент Хабра: RSS + (по умолчанию) kek/v2-обогащение метриками. */
export function createHabrClient(
  httpGet: HttpGet,
  userAgent: string,
  metrics?: HabrMetricsClient,
): HabrClient {
  const kek = metrics ?? createKekMetricsClient(httpGet, userAgent);
  return {
    fetchMetrics: async (id: string) => kek.fetchMetrics(id),
    async fetchTopPosts({ limit = 5, window = 'daily' }: HabrFetchOptions = {}): Promise<
      RawHabrPost[]
    > {
      const rssUrl =
        `https://habr.com/ru/rss/articles/top/${encodeURIComponent(window)}/` +
        `?fl=ru&limit=${limit}`;

      const res = await httpGet(rssUrl, { headers: { 'User-Agent': userAgent } });
      if (!res.ok) {
        throw new Error(`Habr RSS fetch failed (window=${window}): HTTP ${res.status}`);
      }

      const xml = await res.text();
      const items = parseRssItems(xml).slice(0, limit);

      // Обогащаем статьи метриками из kek/v2 параллельно; сбой одной
      // статьи не должен валить весь discovery — fallback на RSS-данные.
      const enriched = await Promise.all(
        items.map(async (item): Promise<RawHabrPost | null> => {
          const id = extractArticleId(item.guid);
          if (!id) return null;

          let metrics: HabrMetrics;
          try {
            metrics = await kek.fetchMetrics(id);
          } catch {
            // Fallback: статья сохранится без точных метрик (0 upvotes,
            // 0 comments), но источник останется. hoursAgo — из RSS pubDate.
            metrics = {
              upvotes: 0,
              comments: 0,
              thumbnailUrl: null,
              source: firstCategory(item.categories) ?? 'Хабр',
              createdUtc: parsePubDateToUnix(item.pubDate),
              textHtml: null,
            };
          }

          // Приоритет source: первый <category> из RSS (чистая категория),
          // затем kek/v2 hubs[0].title (может быть корпоративным блогом),
          // затем 'Хабр'.
          const rssCategory = firstCategory(item.categories);
          const source = rssCategory ?? metrics.source;

          return {
            id,
            title: item.title,
            source,
            upvotes: metrics.upvotes,
            comments: metrics.comments,
            postUrl: stripUtm(item.link),
            createdUtc: metrics.createdUtc,
            thumbnailUrl: metrics.thumbnailUrl,
            textHtml: metrics.textHtml,
          };
        }),
      );
      return enriched.filter((post): post is RawHabrPost => post !== null);
    },
  };
}

/** Создаёт клиент метрик kek/v2. */
export function createKekMetricsClient(httpGet: HttpGet, userAgent: string): HabrMetricsClient {
  return {
    async fetchMetrics(id: string): Promise<HabrMetrics> {
      const url = `https://habr.com/kek/v2/articles/${encodeURIComponent(id)}/?fl=ru`;
      const res = await httpGet(url, { headers: { 'User-Agent': userAgent } });
      if (!res.ok) {
        throw new Error(`Habr kek/v2 fetch failed for article ${id}: HTTP ${res.status}`);
      }
      const body = JSON.parse(await res.text()) as HabrArticleResponse;
      const stats = body?.statistics;
      const hubs = body?.hubs ?? [];
      const lead = body?.leadData;
      const firstHub = hubs[0];
      const hubTitle = firstHub && typeof firstHub.title === 'string' ? firstHub.title : 'Хабр';
      const timePublished =
        typeof body?.timePublished === 'string' ? body.timePublished : undefined;
      const textHtml =
        typeof body?.textHtml === 'string'
          ? body.textHtml
          : typeof lead?.textHtml === 'string'
            ? lead.textHtml
            : null;

      return {
        upvotes: typeof stats?.votesCountPlus === 'number' ? stats.votesCountPlus : 0,
        comments: typeof stats?.commentsCount === 'number' ? stats.commentsCount : 0,
        thumbnailUrl: typeof lead?.imageUrl === 'string' ? lead.imageUrl : null,
        source: hubTitle,
        createdUtc: parseIsoToUnix(timePublished),
        textHtml,
      };
    },
  };
}

// ──────────────────────────────────────────────────────────────────────────
// RSS-парсер (минимальный: достаём item'ы — title, link, guid, pubDate, category).
// ──────────────────────────────────────────────────────────────────────────

interface RssItem {
  title: string;
  link: string;
  guid: string;
  pubDate: string;
  categories: string[];
}

function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  // Регэксп по <item>...</item>; RSS 2.0 от Хабра стабилен.
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let m: RegExpExecArray | null;
  while ((m = itemRe.exec(xml)) !== null) {
    const block = m[1] ?? '';
    const title = extractCdata(extractTag(block, 'title')) ?? '';
    const link = extractCdata(extractTag(block, 'link')) ?? '';
    const guid = extractCdata(extractTag(block, 'guid')) ?? link;
    const pubDate = extractCdata(extractTag(block, 'pubDate')) ?? '';
    const categories: string[] = [];
    const catRe = /<category>([\s\S]*?)<\/category>/gi;
    let cm: RegExpExecArray | null;
    while ((cm = catRe.exec(block)) !== null) {
      const cat = extractCdata(cm[1] ?? '')?.trim();
      if (cat) categories.push(cat);
    }
    items.push({ title, link, guid, pubDate, categories });
  }
  return items;
}

function extractTag(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = re.exec(block);
  return m ? (m[1] ?? '') : null;
}

function extractCdata(s: string | null): string | null {
  if (s === null) return null;
  const m = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(s);
  return m ? (m[1] ?? '') : s.trim();
}

function firstCategory(cats: string[]): string | null {
  return cats.length > 0 ? (cats[0] ?? null) : null;
}

/** id статьи — последнее число из guid/permalink `.../articles/{id}/`. */
export function extractArticleId(guid: string): string | null {
  const m = /\/articles\/(\d+)\/?/.exec(guid);
  return m ? (m[1] ?? null) : null;
}

/** RFC-822 pubDate → Unix-секунды. */
function parsePubDateToUnix(pubDate: string): number {
  const t = Date.parse(pubDate);
  return Number.isNaN(t) ? 0 : Math.floor(t / 1000);
}

/** ISO `timePublished` из kek/v2 → Unix-секунды. */
function parseIsoToUnix(iso: string | undefined): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : Math.floor(t / 1000);
}

/** Убираем utm-параметры из URL статьи (RSS-линки содержат utm_* и HTML-сущности). */
function stripUtm(url: string): string {
  // RSS-фид кодирует `&` как `&amp;`; раскодируем перед парсингом.
  const decoded = url.replace(/&amp;/g, '&');
  try {
    const u = new URL(decoded);
    u.searchParams.delete('utm_source');
    u.searchParams.delete('utm_medium');
    u.searchParams.delete('utm_campaign');
    return u.toString();
  } catch {
    return decoded;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Слабая типизация ответа kek/v2 (недокументированный, но стабильный API).
// Narrowим в рантайме; any намеренно избегаем (typescript_rules.md).
// ──────────────────────────────────────────────────────────────────────────

interface HabrArticleResponse {
  timePublished?: unknown;
  textHtml?: unknown;
  leadData?: { imageUrl?: unknown; textHtml?: unknown } | null;
  statistics?: {
    votesCountPlus?: unknown;
    commentsCount?: unknown;
  } | null;
  hubs?: Array<{ title?: unknown } | null> | null;
}
