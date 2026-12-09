/**
 * Одноразовый диагностический скрипт: вызывает живые Habr/Wikipedia/Commons
 * напрямую (без БД) и печатает собранные данные. Не часть прод-кода —
 * запуск: `npx tsx scripts/discovery-probe.ts`.
 */

import { createHabrClient } from '../src/modules/topics/discovery/habr-client.js';
import { createWikipediaClient } from '../src/modules/topics/discovery/wikipedia-client.js';
import { createCommonsClient } from '../src/modules/topics/discovery/commons-client.js';
import { calcTrendScore, hoursSince } from '../src/modules/topics/discovery/trend-score.js';
import { globalFetch } from '../src/modules/topics/discovery/http-transport.js';

const UA =
  process.env['DISCOVERY_USER_AGENT'] ?? 'quiz-factory-bot/0.1 (discovery; +https://example.org)';

async function main() {
  console.log('=== Discovery probe ===');
  console.log('User-Agent:', UA);
  console.log();

  // 1. Habr — топ публикаций за 24ч (RSS + kek/v2 метрики)
  console.log('--- Habr (топ публикаций, 24ч) ---');
  const habr = createHabrClient(globalFetch, UA);
  try {
    const posts = await habr.fetchTopPosts({ limit: 5, window: 'daily' });
    console.log(`Habr: ${posts.length} публикаций`);
    for (const p of posts) {
      const hours = p.createdUtc > 0 ? hoursSince(p.createdUtc) : 0;
      const score = calcTrendScore(p.upvotes, p.comments, hours);
      console.log(`  • [${score}] "${p.title}"`);
      console.log(`      source: ${p.source} | ↑${p.upvotes} 💬${p.comments} | ${hours}h ago`);
      console.log(`      url: ${p.postUrl}`);
      if (p.thumbnailUrl) console.log(`      thumb: ${p.thumbnailUrl}`);
    }
  } catch (err) {
    console.log(`Habr: FAIL — ${err instanceof Error ? err.message : err}`);
  }
  console.log();

  // 2. Wikipedia + Commons на примере первого заголовка публикации
  console.log('--- Wikipedia + Commons (по заголовку публикации) ---');
  try {
    const posts = await habr.fetchTopPosts({ limit: 1, window: 'daily' });
    if (posts.length > 0 && posts[0]) {
      const query = posts[0].title;
      console.log(`Запрос к Wikipedia: "${query}"`);

      const wiki = createWikipediaClient(globalFetch, UA);
      try {
        const article = await wiki.fetchArticle(query);
        if (article) {
          console.log(`  ✔ статья: "${article.title}" (${article.key})`);
          console.log(`    excerpt: ${article.excerpt.slice(0, 150)}...`);
          console.log(`    introExtract: ${article.introExtract.slice(0, 200)}...`);
          console.log(`    thumbnail: ${article.thumbnailUrl ?? '—'}`);
        } else {
          console.log('  ✖ статья не найдена');
        }
      } catch (err) {
        console.log(`  ✖ Wikipedia fail: ${err instanceof Error ? err.message : err}`);
      }

      const commons = createCommonsClient(globalFetch, UA);
      try {
        const img = await commons.searchImage(query);
        if (img) {
          console.log(`  ✔ Commons: ${img.title}`);
          console.log(`    thumb: ${img.thumbUrl}`);
          console.log(`    license: ${img.license ?? '—'}`);
        } else {
          console.log('  ✖ Commons: изображение не найдено');
        }
      } catch (err) {
        console.log(`  ✖ Commons fail: ${err instanceof Error ? err.message : err}`);
      }
    }
  } catch (err) {
    console.log(`Habr (для Wikipedia): FAIL — ${err instanceof Error ? err.message : err}`);
  }

  console.log();
  console.log('=== done ===');
}

main().catch((err) => {
  console.error('Probe failed:', err);
  process.exit(1);
});
