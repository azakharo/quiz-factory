/**
 * Одноразовая утилита: удалить тестовые темы (артефакты юнит-тестов, которые
 * случайно записались в прод-БД). Запуск: `npx tsx scripts/cleanup-test-topics.ts`.
 */
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { topics } from '../src/db/schema.js';
import { eq } from 'drizzle-orm';

const url = process.env['DATABASE_URL'] ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory';
const sql = postgres(url, { prepare: false, max: 1 });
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
