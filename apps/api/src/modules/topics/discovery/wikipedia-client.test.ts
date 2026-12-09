import { describe, it, expect } from 'vitest';
import { createWikipediaClient } from './wikipedia-client.js';
import type { HttpGet } from './http-transport.js';

/** Мок с маршрутизацией по URL (search/extract/summary). */
function routerMock(routes: Record<string, unknown>): HttpGet {
  return async (url: string) => {
    for (const [key, json] of Object.entries(routes)) {
      if (url.includes(key)) {
        return { ok: true, status: 200, text: async () => JSON.stringify(json) };
      }
    }
    return { ok: false, status: 404, text: async () => '' };
  };
}

describe('createWikipediaClient.fetchArticle', () => {
  it('ищет статью и возвращает введённый абзац + thumbnail', async () => {
    const routes = {
      '/rest.php/v1/search/page': {
        pages: [
          { key: 'Dune:_Part_Two', title: 'Dune: Part Two', excerpt: '<b>Dune</b> film' },
        ],
      },
      '/api.php?action=query&format=json&prop=extracts': {
        query: {
          pages: { '1': { title: 'Dune: Part Two', extract: 'Dune: Part Two is a film.' } },
        },
      },
      '/api/rest_v1/page/summary/': {
        title: 'Dune: Part Two',
        thumbnail: { source: 'https://img.example.com/dune.jpg' },
      },
    };
    const client = createWikipediaClient(routerMock(routes), 'test');
    const article = await client.fetchArticle('Dune Part Two');

    expect(article?.key).toBe('Dune:_Part_Two');
    expect(article?.title).toBe('Dune: Part Two');
    expect(article?.excerpt).toBe('Dune film'); // HTML strip
    expect(article?.introExtract).toBe('Dune: Part Two is a film.');
    expect(article?.thumbnailUrl).toBe('https://img.example.com/dune.jpg');
  });

  it('возвращает null, если поиск ничего не нашёл', async () => {
    const routes = { '/rest.php/v1/search/page': { pages: [] } };
    const client = createWikipediaClient(routerMock(routes), 'test');
    const article = await client.fetchArticle('несуществующая тема');
    expect(article).toBeNull();
  });

  it('не падает, если extract/summary недоступны (best-effort)', async () => {
    const routes = {
      '/rest.php/v1/search/page': {
        pages: [{ key: 'X', title: 'X', excerpt: 'x' }],
      },
      // extract и summary будут 404
    };
    const client = createWikipediaClient(routerMock(routes), 'test');
    const article = await client.fetchArticle('X');
    expect(article?.key).toBe('X');
    expect(article?.introExtract).toBe('');
    expect(article?.thumbnailUrl).toBeNull();
  });

  it('бросает ошибку, если поиск падает с HTTP 500', async () => {
    const fail: HttpGet = async () => ({ ok: false, status: 500, text: async () => '' });
    const client = createWikipediaClient(fail, 'test');
    await expect(client.fetchArticle('X')).rejects.toThrow(/HTTP 500/);
  });
});
