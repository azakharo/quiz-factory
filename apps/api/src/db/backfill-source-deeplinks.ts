/**
 * Одноразовый backfill `questions.source_deeplink` для вопросов, сохранённых
 * до появления колонки (Text Fragments, `#:~:text=`).
 *
 * Идемпотентен: трогает только строки с `source_deeplink IS NULL` и
 * привязанным текстовым материалом. Запуск: `npm run db:backfill-links`
 * из `apps/api`.
 */

import '../config/load-env.js';
import { and, eq, isNull } from 'drizzle-orm';
import { db, pgClient } from './client.js';
import { questions, sourceMaterials } from './schema.js';
import { buildSourceDeeplink } from '../modules/source_materials/deeplink.js';

async function main(): Promise<void> {
  try {
    await backfill();
  } finally {
    await pgClient.end({ timeout: 5 });
  }
}

async function backfill(): Promise<void> {
  const rows = await db
    .select({
      id: questions.id,
      quote: questions.sourceQuote,
      content: sourceMaterials.content,
      sourceUrl: sourceMaterials.sourceUrl,
      kind: sourceMaterials.kind,
    })
    .from(questions)
    .innerJoin(sourceMaterials, eq(questions.sourceMaterialId, sourceMaterials.id))
    .where(and(isNull(questions.sourceDeeplink), eq(sourceMaterials.kind, 'text')));

  let updated = 0;
  for (const row of rows) {
    const deeplink = buildSourceDeeplink(row.sourceUrl, row.quote, row.content);
    if (deeplink === row.sourceUrl) continue;
    await db
      .update(questions)
      .set({ sourceDeeplink: deeplink, updatedAt: new Date() })
      .where(eq(questions.id, row.id));
    updated++;
  }

  console.log(`Backfilled source_deeplink: ${updated} of ${rows.length} questions`);
}

await main().catch((err: unknown) => {
  console.error('✖ Ошибка backfill source_deeplink:', err);
  process.exitCode = 1;
});
