/**
 * Wikipedia REST + MediaWiki API клиент (ADR §3.1).
 *
 * Используются два эндпойнта:
 *   1. Поиск статьи по ключевой сущности:
 *        GET https://en.wikipedia.org/w/rest.php/v1/search/page?q={q}&limit=1
 *      Возвращает `key` статьи (для следующего шага) и короткий excerpt.
 *   2. Извлечение введённого абзаца (plain text):
 *        GET https://en.wikipedia.org/w/api.php?action=query&format=json
 *            &prop=extracts&titles={key}&exintro=1&explaintext=1&origin=*
 *   3. Thumbnail/обложка статьи:
 *        GET https://en.wikipedia.org/api/rest_v1/page/summary/{key}
 */

import type { HttpGet } from './http-transport.js';

export interface WikipediaArticle {
  key: string;
  title: string;
  excerpt: string;
  introExtract: string;
  thumbnailUrl: string | null;
}

export interface WikipediaClient {
  /** Найти статью и вернуть введённый абзац + thumbnail по поисковому запросу. */
  fetchArticle(query: string): Promise<WikipediaArticle | null>;
}

interface SearchResponse {
  pages?: Array<{
    key?: unknown;
    title?: unknown;
    excerpt?: unknown;
  }>;
}

interface ExtractResponse {
  query?: {
    pages?: Record<string, { title?: unknown; extract?: unknown }>;
  };
}

interface SummaryResponse {
  title?: unknown;
  thumbnail?: { source?: unknown };
  originalimage?: { source?: unknown };
}

export function createWikipediaClient(httpGet: HttpGet, userAgent: string): WikipediaClient {
  return {
    async fetchArticle(query: string): Promise<WikipediaArticle | null> {
      const searchUrl =
        `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=1`;
      const searchRes = await httpGet(searchUrl, { headers: { 'User-Agent': userAgent } });
      if (!searchRes.ok) {
        throw new Error(`Wikipedia search failed for "${query}": HTTP ${searchRes.status}`);
      }
      const search = JSON.parse(await searchRes.text()) as SearchResponse;
      const first = search.pages?.[0];
      if (!first || typeof first.key !== 'string' || typeof first.title !== 'string') {
        return null;
      }
      const key: string = first.key;
      const title: string = first.title;
      const excerpt =
        typeof first.excerpt === 'string' ? stripHtml(first.excerpt) : '';

      // Извлечение введённого plain-text абзаца.
      const extractUrl =
        `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts` +
        `&titles=${encodeURIComponent(key)}&exintro=1&explaintext=1&origin=*`;
      let introExtract = '';
      try {
        const extractRes = await httpGet(extractUrl, { headers: { 'User-Agent': userAgent } });
        if (extractRes.ok) {
          const body = JSON.parse(await extractRes.text()) as ExtractResponse;
          const page = body.query?.pages ? Object.values(body.query.pages)[0] : undefined;
          if (page && typeof page.extract === 'string') {
            introExtract = page.extract;
          }
        }
      } catch {
        // Thumbnail/extract — не критичны; источник засчитаем даже без них.
      }

      // Thumbnail/обложка через summary-эндпойнт.
      let thumbnailUrl: string | null = null;
      try {
        const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`;
        const summaryRes = await httpGet(summaryUrl, { headers: { 'User-Agent': userAgent } });
        if (summaryRes.ok) {
          const summary = JSON.parse(await summaryRes.text()) as SummaryResponse;
          const src =
            summary.originalimage?.source ?? summary.thumbnail?.source;
          thumbnailUrl = typeof src === 'string' ? src : null;
        }
      } catch {
        // ignore
      }

      return { key, title, excerpt, introExtract, thumbnailUrl };
    },
  };
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').trim();
}
