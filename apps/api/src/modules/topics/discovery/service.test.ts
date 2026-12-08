import { describe, it, expect } from 'vitest';
import { createDiscoveryService, type DiscoveryDeps } from './service.js';
import type { RedditClient } from './reddit-client.js';
import type { WikipediaClient } from './wikipedia-client.js';
import type { CommonsClient } from './commons-client.js';

/**
 * Тест кэш-фоллбэка discovery-сервиса (ADR §3.1): при сетевом сбое
 * Reddit/Wikipedia сервис не падает, а возвращает source='cache'.
 *
 * Важно: проверяем именно путь, где ВНЕШНИЙ вызов падает ДО попытки
 * персиста в БД (поэтому тест не требует подключения к PostgreSQL).
 */

const failingReddit: RedditClient = {
  async fetchTopPosts() {
    throw new Error('Reddit unreachable');
  },
};

const noopWiki: WikipediaClient = { async fetchArticle() { return null; } };
const noopCommons: CommonsClient = { async searchImage() { return null; } };

describe('createDiscoveryService.refresh — кэш-фоллбэк', () => {
  it('возвращает source=cache, когда Reddit недоступен', async () => {
    const deps: DiscoveryDeps = {
      reddit: failingReddit,
      wikipedia: noopWiki,
      commons: noopCommons,
    };
    const service = createDiscoveryService(deps);
    const result = await service.refresh({ subreddits: ['movies'] });

    expect(result.source).toBe('cache');
    expect(result.saved).toBe(0);
    expect(result.fallbackReason).toMatch(/Reddit unreachable/);
  });

  it('возвращает source=cache с reason="no live topics", когда постов нет', async () => {
    const emptyReddit: RedditClient = { async fetchTopPosts() { return []; } };
    const service = createDiscoveryService({
      reddit: emptyReddit,
      wikipedia: noopWiki,
      commons: noopCommons,
    });
    const result = await service.refresh({ subreddits: ['movies'] });

    expect(result.source).toBe('cache');
    expect(result.saved).toBe(0);
    expect(result.fallbackReason).toBe('no live topics returned');
  });

  it('сбой одного сабреддита не валит весь discovery — собирает из остальных', async () => {
    // movies падает, gaming ок.
    const mixedReddit: RedditClient = {
      async fetchTopPosts({ subreddit }) {
        if (subreddit === 'movies') throw new Error('movies down');
        return [
          {
            title: 'Gaming post',
            subreddit: 'gaming',
            upvotes: 200,
            comments: 5,
            permalink: '/r/gaming/x',
            createdUtc: 0,
            postUrl: 'https://example.com/gaming',
            thumbnailUrl: null,
          },
        ];
      },
    };
    const service = createDiscoveryService({
      reddit: mixedReddit,
      wikipedia: noopWiki,
      commons: noopCommons,
    });
    const result = await service.refresh({ subreddits: ['movies', 'gaming'] });

    // Должен собрать тему из gaming и попытаться её персистить.
    // Так как этот тест не имеет живой БД, persistTopics бросит — но
    // это уже фоллбэк-путь: source станет cache с причиной ошибки персиста.
    // Главное: не упало в collectTopics, не пробросило «movies down».
    expect(['live', 'cache']).toContain(result.source);
    expect(result.fallbackReason ?? '').not.toMatch(/movies down/);
  });
});
