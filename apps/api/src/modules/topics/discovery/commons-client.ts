/**
 * Wikimedia Commons API клиент (ADR §3.1).
 *
 * Поиск лицензионных изображений/постеров через MediaWiki API:
 *   GET https://commons.wikimedia.org/w/api.php?action=query&generator=search
 *       &gsrsearch={q}&gsrnamespace=6&gsrlimit=1&prop=imageinfo
 *       &iiprop=url|extmetadata&iiurlwidth=640&origin=*
 *
 * Возвращает thumburl (640px), полный url и краткую лицензию из extmetadata.
 */

import type { HttpGet } from './http-transport.js';

export interface CommonsImage {
  title: string;
  thumbUrl: string;
  url: string;
  license: string | null;
  descriptionUrl: string | null;
}

export interface CommonsClient {
  /** Найти первое подходящее изображение по поисковому запросу. */
  searchImage(query: string): Promise<CommonsImage | null>;
}

interface CommonsResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: unknown;
        imageinfo?: Array<{
          thumburl?: unknown;
          url?: unknown;
          descriptionurl?: unknown;
          extmetadata?: {
            LicenseShortName?: { value?: unknown };
            ImageDescription?: { value?: unknown };
          };
        }>;
      }
    >;
  };
}

export function createCommonsClient(httpGet: HttpGet, userAgent: string): CommonsClient {
  return {
    async searchImage(query: string): Promise<CommonsImage | null> {
      const url =
        `https://commons.wikimedia.org/w/api.php?action=query&format=json` +
        `&generator=search&gsrsearch=${encodeURIComponent(query)}` +
        `&gsrnamespace=6&gsrlimit=1&prop=imageinfo` +
        `&iiprop=url|extmetadata&iiurlwidth=640&origin=*`;

      const res = await httpGet(url, { headers: { 'User-Agent': userAgent } });
      if (!res.ok) {
        throw new Error(`Commons search failed for "${query}": HTTP ${res.status}`);
      }
      // Wikimedia отвечает обычным текстом (например, 429 rate-limit) вместо JSON.
      let body: CommonsResponse;
      try {
        body = JSON.parse(await res.text()) as CommonsResponse;
      } catch {
        return null;
      }
      const pages = body.query?.pages;
      if (!pages) return null;
      const first = Object.values(pages)[0];
      const info = first?.imageinfo?.[0];
      if (!info) return null;

      const thumbUrl = typeof info.thumburl === 'string' ? info.thumburl : '';
      const fullUrl = typeof info.url === 'string' ? info.url : '';
      if (!thumbUrl && !fullUrl) return null;

      return {
        title: typeof first?.title === 'string' ? first.title : '',
        thumbUrl: thumbUrl || fullUrl,
        url: fullUrl || thumbUrl,
        license: readLicense(info.extmetadata),
        descriptionUrl: typeof info.descriptionurl === 'string' ? info.descriptionurl : null,
      };
    },
  };
}

function readLicense(
  meta:
    | {
        LicenseShortName?: { value?: unknown };
      }
    | undefined,
): string | null {
  const v = meta?.LicenseShortName?.value;
  return typeof v === 'string' ? stripHtml(v) : null;
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, '').trim();
}
