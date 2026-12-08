import { describe, it, expect } from 'vitest';
import { createRedditClient, type HttpGet } from './reddit-client.js';

/** Мок HTTP-транспорта: возвращает предзаготовленный JSON-ответ. */
function mockGet(json: unknown, status = 200): HttpGet {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(json),
  });
}

describe('createRedditClient.fetchTopPosts', () => {
  it('парсит топ-посты из Reddit JSON', async () => {
    const redditJson = {
      kind: 'Listing',
      data: {
        children: [
          {
            data: {
              title: 'Dune Part Two dominates',
              subreddit: 'movies',
              ups: 42800,
              num_comments: 3150,
              permalink: '/r/movies/comments/dune',
              created_utc: 1700000000,
              url: 'https://example.com/dune',
              preview: { images: [{ source: { url: 'https://img.example.com/dune.jpg' } }] },
            },
          },
          {
            data: {
              title: 'Helldivers 2 sales',
              subreddit: 'movies',
              ups: 58600,
              num_comments: 7800,
              permalink: '/r/gaming/comments/hd2',
              created_utc: 1700003600,
              url: 'https://i.redd.it/hd2.png',
            },
          },
        ],
      },
    };

    const client = createRedditClient(mockGet(redditJson), 'test-ua');
    const posts = await client.fetchTopPosts({ subreddit: 'movies', limit: 2 });

    expect(posts).toHaveLength(2);
    expect(posts[0]?.title).toBe('Dune Part Two dominates');
    expect(posts[0]?.upvotes).toBe(42800);
    expect(posts[0]?.comments).toBe(3150);
    expect(posts[0]?.thumbnailUrl).toBe('https://img.example.com/dune.jpg');
    expect(posts[1]?.thumbnailUrl).toBeNull();
    expect(posts[1]?.postUrl).toBe('https://i.redd.it/hd2.png');
  });

  it('бросает ошибку при HTTP 403 (без валидного User-Agent)', async () => {
    const client = createRedditClient(mockGet({ data: { children: [] } }, 403), 'bad');
    await expect(client.fetchTopPosts({ subreddit: 'movies' })).rejects.toThrow(/HTTP 403/);
  });

  it('бросает ошибку при HTTP 429 (rate limit)', async () => {
    const client = createRedditClient(mockGet({ data: { children: [] } }, 429), 'test');
    await expect(client.fetchTopPosts({ subreddit: 'movies' })).rejects.toThrow(/HTTP 429/);
  });

  it('пропускает посты без обязательных полей', async () => {
    const redditJson = {
      data: {
        children: [
          { data: { subreddit: 'movies' } }, // нет title/permalink
          {
            data: {
              title: 'Ok post',
              permalink: '/r/movies/ok',
              ups: 10,
              num_comments: 1,
              created_utc: 0,
              url: 'https://example.com',
            },
          },
        ],
      },
    };
    const client = createRedditClient(mockGet(redditJson), 'test');
    const posts = await client.fetchTopPosts({ subreddit: 'movies' });
    expect(posts).toHaveLength(1);
    expect(posts[0]?.title).toBe('Ok post');
  });

  it('подставляет subreddit из опции, если в посте его нет', async () => {
    const redditJson = {
      data: {
        children: [
          {
            data: {
              title: 'X',
              permalink: '/r/movies/x',
              ups: 1,
              num_comments: 0,
              created_utc: 0,
              url: 'https://example.com',
            },
          },
        ],
      },
    };
    const client = createRedditClient(mockGet(redditJson), 'test');
    const posts = await client.fetchTopPosts({ subreddit: 'movies' });
    expect(posts[0]?.subreddit).toBe('movies');
  });
});
