/**
 * Одноразовый диагностический скрипт: вызывает живой Habr
 * напрямую (без БД) и печатает собранные данные. Не часть прод-кода —
 * запуск: `npx tsx scripts/discovery-probe.ts`.
 */

import { createHabrClient } from '../src/modules/topics/discovery/habr-client.js';
import { calcTrendScore, hoursSince } from '../src/modules/topics/discovery/trend-score.js';
import { globalFetch } from '../src/modules/topics/discovery/http-transport.js';
import { env } from '../src/config/env.js';

const UA = env.discoveryUserAgent;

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

  console.log('=== done ===');
}

main().catch((err) => {
  console.error('Probe failed:', err);
  process.exit(1);
});
