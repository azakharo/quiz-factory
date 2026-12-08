/**
 * Reddit-клиент (ADR §3.1): топ-посты за 24ч из публичного JSON-фида
 * `r/movies`, `r/gaming`, `r/television`, `r/technology` без OAuth.
 *
 * Используется публичный эндпойнт:
 *   GET https://www.reddit.com/r/{subreddit}/top.json?t=day&limit=N&raw_json=1
 *
 * Требуется осмысленный User-Agent — без него Reddit часто отвечает 403/429.
 */

/** Сырой пост Reddit (только нужные поля из `data.children[].data`). */
export interface RawRedditPost {
  title: string;
  subreddit: string;
  upvotes: number;
  comments: number;
  permalink: string;
  createdUtc: number;
  postUrl: string;
  thumbnailUrl: string | null;
}

/** Параметры запроса к Reddit. */
export interface RedditFetchOptions {
  subreddit: string;
  limit?: number;
  /** Окно времени: `day` (по умолчанию) / `week` / … */
  time?: string;
}

/** Контракт HTTP-транспорта — вынесен, чтобы тесты могли подменять fetch. */
export type HttpGet = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

export interface RedditClient {
  /** Топ-посты сабреддита за указанное окно времени. */
  fetchTopPosts(opts: RedditFetchOptions): Promise<RawRedditPost[]>;
}

interface RedditListingChild {
  data?: {
    title?: unknown;
    subreddit?: unknown;
    ups?: unknown;
    num_comments?: unknown;
    permalink?: unknown;
    created_utc?: unknown;
    url?: unknown;
    preview?: unknown;
  };
}

interface RedditListing {
  data?: {
    children?: RedditListingChild[];
  };
}

interface RedditResponse {
  kind?: unknown;
  data?: RedditListing['data'];
}

/**
 * Создаёт Reddit-клиент на основе переданного HTTP-транспорта.
 *
 * По умолчанию используется глобальный `fetch`. В тестах передаётся мок.
 */
export function createRedditClient(
  httpGet: HttpGet,
  userAgent: string,
): RedditClient {
  return {
    async fetchTopPosts({ subreddit, limit = 5, time = 'day' }): Promise<RawRedditPost[]> {
      const url = `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/top.json?t=${encodeURIComponent(time)}&limit=${limit}&raw_json=1`;

      const res = await httpGet(url, { headers: { 'User-Agent': userAgent } });
      if (!res.ok) {
        // Любой сетевой сбой Reddit — кидаем; discovery-слой обработает фоллбэк в кэш.
        throw new Error(
          `Reddit fetch failed for r/${subreddit}: HTTP ${res.status}`,
        );
      }

      const body = (JSON.parse(await res.text()) as RedditResponse).data?.children ?? [];
      const posts: RawRedditPost[] = [];
      for (const child of body) {
        const d = child.data;
        if (!d) continue;
        // Строгая типизация: от Reddit не гарантируются типы, поэтому narrowим.
        if (typeof d.title !== 'string' || typeof d.permalink !== 'string') continue;
        const createdUtc = typeof d.created_utc === 'number' ? d.created_utc : 0;
        posts.push({
          title: d.title,
          subreddit: typeof d.subreddit === 'string' ? d.subreddit : subreddit,
          upvotes: typeof d.ups === 'number' ? d.ups : 0,
          comments: typeof d.num_comments === 'number' ? d.num_comments : 0,
          permalink: d.permalink,
          createdUtc,
          postUrl: typeof d.url === 'string' ? d.url : `https://www.reddit.com${d.permalink}`,
          thumbnailUrl: extractThumbnail(d.preview),
        });
      }
      return posts;
    },
  };
}

/** Достаёт URL картинки-превью из `preview.images[0].source.url` (Reddit кодирует HTML-сущности). */
function extractThumbnail(preview: unknown): string | null {
  if (!preview || typeof preview !== 'object') return null;
  const images = (preview as { images?: unknown }).images;
  if (!Array.isArray(images)) return null;
  const first = images[0];
  if (!first || typeof first !== 'object') return null;
  const source = (first as { source?: unknown }).source;
  if (!source || typeof source !== 'object') return null;
  const url = (source as { url?: unknown }).url;
  return typeof url === 'string' ? decodeHtmlEntities(url) : null;
}

function decodeHtmlEntities(s: string): string {
  // Reddit кодирует HTML-сущности в URL картинок; раскодируем минимум,
  // необходимый для корректных URL.
  return s
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/&#39;/g, "'");
}
