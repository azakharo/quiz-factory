/**
 * Одноразовая утилита: удалить тестовые темы (артефакты юнит-тестов, которые
 * случайно записались в прод-БД). Запуск: `npx tsx scripts/cleanup-test-topics.ts`.
 */
import { env } from '../src/config/env.js';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { topics } from '../src/db/schema.js';
import { eq } from 'drizzle-orm';

const sql = postgres(env.databaseUrl, { prepare: false, max: 1 });
const db = drizzle(sql, { schema: { topics } });

async function main() {
  const removed = await db
    .delete(topics)
    .where(eq(topics.postUrl, 'https://example.com/gaming'))
    .returning({ id: topics.id, title: topics.title });
  console.log('removed:', JSON.stringify(removed, null, 2));
  await sql.end({ timeout: 5 });
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
