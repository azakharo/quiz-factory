import '../config/load-env.js';
import { env } from '../config/env.js';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

async function main() {
  const sql = postgres(env.databaseUrl, { prepare: false, max: 1 });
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
