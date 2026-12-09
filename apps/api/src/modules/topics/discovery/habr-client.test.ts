import { describe, it, expect } from 'vitest';
import { createHabrClient, type HabrMetricsClient } from './habr-client.js';
import type { HttpGet } from './http-transport.js';

/**
 * Мок HTTP с маршрутизацией по подстроке URL: RSS-фид и kek/v2-эндпоинты.
 */
function routerMock(routes: Record<string, string>): HttpGet {
  return async (url: string) => {
    for (const [key, body] of Object.entries(routes)) {
      if (url.includes(key)) {
        return { ok: true, status: 200, text: async () => body };
      }
    }
    return { ok: false, status: 404, text: async () => '' };
  };
}

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title><![CDATA[SQLite 3.54.1 — последний человеческий релиз]]></title>
      <link><![CDATA[https://habr.com/ru/articles/1117338/?utm_source=habrahabr&utm_medium=rss]]></link>
      <guid>https://habr.com/ru/articles/1117338/</guid>
      <pubDate>Tue, 08 Dec 2026 09:55:46 GMT</pubDate>
      <category><![CDATA[sqlite]]></category>
    </item>
    <item>
      <title><![CDATA[Приватное облако без кофеина]]></title>
      <link><![CDATA[https://habr.com/ru/companies/jetinfosystems/articles/1117242/?utm_source=habr]]></link>
      <guid>https://habr.com/ru/companies/jetinfosystems/articles/1117242/</guid>
      <pubDate>Tue, 08 Dec 2026 08:54:15 GMT</pubDate>
      <category><![CDATA[devops]]></category>
    </item>
  </channel>
</rss>`;

const KEK_FIXTURE = (id: string, votes: number, comments: number, hub: string) =>
  JSON.stringify({
    timePublished: '2026-12-08T09:55:46+00:00',
    leadData: { imageUrl: `https://habrastorage.org/img-${id}.png` },
    statistics: { votesCountPlus: votes, commentsCount: comments },
    hubs: [{ title: hub }],
    textHtml: `<p>Текст статьи ${id}</p>`,
  });

describe('createHabrClient.fetchTopPosts', () => {
  it('парсит RSS и обогащает метриками из kek/v2', async () => {
    const http = routerMock({
      '/rss/articles/top/daily/': RSS_FIXTURE,
      '/kek/v2/articles/1117338/': KEK_FIXTURE('1117338', 40, 86, 'SQLite'),
      '/kek/v2/articles/1117242/': KEK_FIXTURE('1117242', 58, 42, 'DevOps'),
    });
    const client = createHabrClient(http, 'test-ua');
    const posts = await client.fetchTopPosts({ limit: 2, window: 'daily' });

    expect(posts).toHaveLength(2);
    const [p1, p2] = posts;
    expect(p1?.title).toBe('SQLite 3.54.1 — последний человеческий релиз');
    expect(p1?.source).toBe('sqlite'); // ADR §3.1: первый <category> из RSS
    expect(p1?.upvotes).toBe(40);
    expect(p1?.comments).toBe(86);
    expect(p1?.postUrl).toBe('https://habr.com/ru/articles/1117338/'); // utm stripped
    expect(p1?.thumbnailUrl).toBe('https://habrastorage.org/img-1117338.png');
    expect(p1?.createdUtc).toBeGreaterThan(0);
    expect(p1?.textHtml).toBe('<p>Текст статьи 1117338</p>');

    expect(p2?.source).toBe('devops'); // первый <category> из RSS
    expect(p2?.upvotes).toBe(58);
  });

  it('бросает ошибку при HTTP-сбое RSS', async () => {
    const fail: HttpGet = async () => ({ ok: false, status: 503, text: async () => '' });
    const client = createHabrClient(fail, 'test');
    await expect(client.fetchTopPosts({})).rejects.toThrow(/HTTP 503/);
  });

  it('fallback на RSS-данные, если kek/v2 падает', async () => {
    // RSS ок, kek/v2 404 — статью берём из RSS, метрики=0.
    const http: HttpGet = async (url) => {
      if (url.includes('/rss/')) {
        return { ok: true, status: 200, text: async () => RSS_FIXTURE };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const failingMetrics: HabrMetricsClient = {
      async fetchMetrics() {
        throw new Error('kek down');
      },
    };
    const client = createHabrClient(http, 'test', failingMetrics);
    const posts = await client.fetchTopPosts({ limit: 2 });

    expect(posts).toHaveLength(2);
    expect(posts[0]?.upvotes).toBe(0); // fallback
    expect(posts[0]?.comments).toBe(0);
    expect(posts[0]?.textHtml).toBeNull(); // kek/v2 упал — текста нет
    expect(posts[0]?.source).toBe('sqlite'); // из RSS <category>
    expect(posts[0]?.title).toBe('SQLite 3.54.1 — последний человеческий релиз');
  });
});
