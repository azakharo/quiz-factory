import '../config/load-env.js';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

const dbUrl = process.env.DATABASE_URL ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory';

async function main() {
  const sql = postgres(dbUrl, { prepare: false, max: 1 });
  const db = drizzle(sql);

  console.log('▶ Применение миграций из ./drizzle ...');
  await migrate(db, { migrationsFolder: './drizzle' });
  console.log('✔ Миграции применены.');

  await sql.end({ timeout: 5 });
  process.exit(0);
}

main().catch((err) => {
  console.error('✖ Ошибка применения миграций:', err);
  process.exit(1);
});
