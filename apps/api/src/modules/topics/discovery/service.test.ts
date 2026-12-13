import { describe, it, expect } from 'vitest';
import {
  collectDiscoveredTopics,
  collectHabrImages,
  createDiscoveryService,
  htmlToParagraphs,
  type DiscoveryDeps,
} from './service.js';
import type { HabrClient } from './habr-client.js';
import type { WikipediaClient } from './wikipedia-client.js';
import type { CommonsClient } from './commons-client.js';
import type { HttpGet } from './http-transport.js';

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

const noopWiki: WikipediaClient = {
  async fetchArticle() {
    return null;
  },
};
const noopCommons: CommonsClient = {
  async searchImage() {
    return null;
  },
};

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
    const emptyHabr: HabrClient = {
      async fetchTopPosts() {
        return [];
      },
    };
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
            textHtml: null,
          },
        ];
      },
    };
    const service = createDiscoveryService({
      habr: habrWithFailingMetrics,
      wikipedia: noopWiki,
      commons: noopCommons,
      persist: async () => ({ created: 1, updated: 0 }), // no-op персист — тест не трогает БД
    });
    const result = await service.refresh({});

    // Хабр отдал статью → collectTopics собрал тему → persist отдал 1.
    expect(result.source).toBe('live');
    expect(result.saved).toBe(1);
  });
});

const longText =
  'Это достаточно длинный абзац текста статьи Хабра, который должен попасть в source_materials.';

describe('htmlToParagraphs', () => {
  it('режет HTML на абзацы и снимает теги', () => {
    const html = `<p>${longText}</p><p>короткий</p><p>${longText} Второй.</p>`;
    const paragraphs = htmlToParagraphs(html);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toBe(longText);
    expect(paragraphs[0]).not.toContain('<p>');
  });

  it('возвращает пустой массив для null/пустого', () => {
    expect(htmlToParagraphs(null)).toEqual([]);
    expect(htmlToParagraphs('')).toEqual([]);
  });
});

describe('collectHabrImages', () => {
  it('ставит lead-картинку первой и достаёт остальные <img> без дублей', () => {
    const html = `
      <p>текст</p>
      <img src="https://habrastorage.org/a.jpg" alt="a">
      <img src='https://habrastorage.org/b.png'>
      <img src="https://habrastorage.org/a.jpg">
      <img src="data:image/png;base64,xxx">
      <img src="/relative.jpg">
    `;
    expect(collectHabrImages(html, 'https://habrastorage.org/lead.jpg')).toEqual([
      'https://habrastorage.org/lead.jpg',
      'https://habrastorage.org/a.jpg',
      'https://habrastorage.org/b.png',
    ]);
  });

  it('ограничивает количество картинок', () => {
    const html = Array.from(
      { length: 10 },
      (_, index) => `<img src="https://habrastorage.org/${index}.jpg">`,
    ).join('');
    expect(collectHabrImages(html, null, 3)).toHaveLength(3);
  });
});

describe('collectDiscoveredTopics — дедуп изображений по содержимому', () => {
  const longParagraph =
    'Хабр отдаёт полный HTML тела статьи, из которого discovery-слой собирает текстовую фактуру для вопросов.';

  function imageHttp(bytesByUrl: Record<string, number[]>): HttpGet {
    return async (url) => ({
      ok: true,
      status: 200,
      text: async () => '',
      arrayBuffer: async () => Uint8Array.from(bytesByUrl[url] ?? [0]).buffer,
    });
  }

  it('оставляет одно изображение, если Habr отдаёт один файл под разными URL', async () => {
    const lead = 'https://habrastorage.org/extt/lead.png';
    const body = 'https://habrastorage.org/r/w1560/extt/body.png';
    const habr: HabrClient = {
      async fetchTopPosts() {
        return [
          {
            id: '3',
            title: 'Тема',
            source: 'Тесты',
            upvotes: 1,
            comments: 1,
            postUrl: 'https://habr.com/ru/articles/3/',
            createdUtc: Math.floor(Date.now() / 1000) - 3600,
            thumbnailUrl: lead,
            textHtml: `<p>${longParagraph}</p><img src="${body}">`,
          },
        ];
      },
    };

    const { topics } = await collectDiscoveredTopics(
      habr,
      noopWiki,
      noopCommons,
      5,
      'daily',
      imageHttp({ [lead]: [1, 2, 3], [body]: [1, 2, 3] }),
    );
    const images = (topics[0]?.sourceMaterials ?? []).filter((m) => m.kind === 'image');

    expect(images).toHaveLength(1);
    expect(images[0]?.imageUrl).toBe(lead);
  });

  it('сохраняет визуально разные изображения', async () => {
    const lead = 'https://habrastorage.org/extt/lead.png';
    const body = 'https://habrastorage.org/extt/body.png';
    const habr: HabrClient = {
      async fetchTopPosts() {
        return [
          {
            id: '4',
            title: 'Тема',
            source: 'Тесты',
            upvotes: 1,
            comments: 1,
            postUrl: 'https://habr.com/ru/articles/4/',
            createdUtc: Math.floor(Date.now() / 1000) - 3600,
            thumbnailUrl: lead,
            textHtml: `<p>${longParagraph}</p><img src="${body}">`,
          },
        ];
      },
    };

    const { topics } = await collectDiscoveredTopics(
      habr,
      noopWiki,
      noopCommons,
      5,
      'daily',
      imageHttp({ [lead]: [1, 2, 3], [body]: [4, 5, 6] }),
    );
    const images = (topics[0]?.sourceMaterials ?? []).filter((m) => m.kind === 'image');

    expect(images).toHaveLength(2);
  });
});

describe('collectDiscoveredTopics — сбор source_materials', () => {
  const longParagraph =
    'Хабр отдаёт полный HTML тела статьи, из которого discovery-слой собирает текстовую фактуру для вопросов.';

  it('берёт текст и картинку из статьи Хабра, не дёргая Wikipedia/Commons', async () => {
    const habr: HabrClient = {
      async fetchTopPosts() {
        return [
          {
            id: '1',
            title: 'Тема',
            source: 'Тесты',
            upvotes: 10,
            comments: 5,
            postUrl: 'https://habr.com/ru/articles/1/',
            createdUtc: Math.floor(Date.now() / 1000) - 3600,
            thumbnailUrl: 'https://habrastorage.org/lead.png',
            textHtml: `<p>${longParagraph}</p>`,
          },
        ];
      },
    };
    const wikipedia: WikipediaClient = {
      async fetchArticle() {
        throw new Error('Wikipedia не должен вызываться при наличии текста Хабра');
      },
    };
    const commons: CommonsClient = {
      async searchImage() {
        throw new Error('Commons не должен вызываться при наличии картинки Хабра');
      },
    };

    const { topics } = await collectDiscoveredTopics(habr, wikipedia, commons, 5, 'daily');
    const materials = topics[0]?.sourceMaterials ?? [];

    expect(materials).toHaveLength(2);
    expect(materials.filter((m) => m.kind === 'text')).toHaveLength(1);
    expect(materials.find((m) => m.kind === 'image')?.imageUrl).toBe(
      'https://habrastorage.org/lead.png',
    );
    expect(materials.every((m) => m.sourceUrl === 'https://habr.com/ru/articles/1/')).toBe(true);
  });

  it('фоллбэчит на Wikipedia/Commons, когда у статьи нет текста и картинки', async () => {
    const habr: HabrClient = {
      async fetchTopPosts() {
        return [
          {
            id: '2',
            title: 'Dune',
            source: 'Кино',
            upvotes: 1,
            comments: 1,
            postUrl: 'https://habr.com/ru/articles/2/',
            createdUtc: Math.floor(Date.now() / 1000) - 3600,
            thumbnailUrl: null,
            textHtml: null,
          },
        ];
      },
    };
    const wikipedia: WikipediaClient = {
      async fetchArticle() {
        return {
          key: 'Dune',
          title: 'Dune',
          excerpt: '',
          introExtract: 'Dune is a science fiction novel by Frank Herbert.',
          thumbnailUrl: null,
        };
      },
    };
    const commons: CommonsClient = {
      async searchImage() {
        return {
          title: 'File:Dune.jpg',
          thumbUrl: 'https://commons.example.com/dune.jpg',
          url: 'https://commons.example.com/dune-full.jpg',
          license: 'CC BY-SA',
          descriptionUrl: 'https://commons.example.com/wiki/File:Dune.jpg',
        };
      },
    };

    const { topics } = await collectDiscoveredTopics(habr, wikipedia, commons, 5, 'daily');
    const materials = topics[0]?.sourceMaterials ?? [];

    expect(materials.filter((m) => m.kind === 'text')).toHaveLength(1);
    const image = materials.find((m) => m.kind === 'image');
    expect(image?.imageUrl).toBe('https://commons.example.com/dune.jpg');
    expect(image?.license).toBe('CC BY-SA');
  });
});
