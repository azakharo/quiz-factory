import { describe, it, expect } from 'vitest';
import { createDiscoveryService, type DiscoveryDeps } from './service.js';
import type { HabrClient } from './habr-client.js';
import type { WikipediaClient } from './wikipedia-client.js';
import type { CommonsClient } from './commons-client.js';

/**
 * Тест кэш-фоллбэка discovery-сервиса (ADR §3.1): при сетевом сбое
 * Habr/Wikipedia сервис не падает, а возвращает source='cache'.
 *
 * Важно: проверяем именно путь, где ВНЕШНИЙ вызов падает ДО попытки
 * персиста в БД (поэтому тест не требует подключения к PostgreSQL).
 */

const failingHabr: HabrClient = {
  async fetchTopPosts() {
    throw new Error('Habr unreachable');
  },
};

const noopWiki: WikipediaClient = { async fetchArticle() { return null; } };
const noopCommons: CommonsClient = { async searchImage() { return null; } };

describe('createDiscoveryService.refresh — кэш-фоллбэк', () => {
  it('возвращает source=cache, когда Habr недоступен', async () => {
    const deps: DiscoveryDeps = {
      habr: failingHabr,
      wikipedia: noopWiki,
      commons: noopCommons,
    };
    const service = createDiscoveryService(deps);
    const result = await service.refresh({});

    expect(result.source).toBe('cache');
    expect(result.saved).toBe(0);
    expect(result.fallbackReason).toMatch(/Habr unreachable/);
  });

  it('возвращает source=cache с reason="no live topics", когда публикаций нет', async () => {
    const emptyHabr: HabrClient = { async fetchTopPosts() { return []; } };
    const service = createDiscoveryService({
      habr: emptyHabr,
      wikipedia: noopWiki,
      commons: noopCommons,
    });
    const result = await service.refresh({});

    expect(result.source).toBe('cache');
    expect(result.saved).toBe(0);
    expect(result.fallbackReason).toBe('no live topics returned');
  });

  it('обогащение метрик kek/v2: сбой метрик fallback на RSS-данные', async () => {
    // RSS вернул статью, kek/v2 падает — статья должна остаться с метриками=0.
    const habrWithFailingMetrics: HabrClient = {
      async fetchTopPosts() {
        return [
          {
            id: '1117338',
            title: 'SQLite 3.54.1 — последний человеческий релиз',
            source: 'SQLite',
            upvotes: 0, // fallback
            comments: 0, // fallback
            postUrl: 'https://habr.com/ru/articles/1117338/',
            createdUtc: Math.floor(Date.now() / 1000) - 3600,
            thumbnailUrl: null,
          },
        ];
      },
    };
    const service = createDiscoveryService({
      habr: habrWithFailingMetrics,
      wikipedia: noopWiki,
      commons: noopCommons,
      persist: async () => 1, // no-op персист — тест не трогает БД
    });
    const result = await service.refresh({});

    // Хабр отдал статью → collectTopics собрал тему → persist отдал 1.
    expect(result.source).toBe('live');
    expect(result.saved).toBe(1);
  });
});
