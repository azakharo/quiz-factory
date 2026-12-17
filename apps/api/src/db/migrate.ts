import { fileURLToPath } from 'node:url';
import '../config/load-env.js';
import { env } from '../config/env.js';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

// Путь от модуля, а не от cwd: работает и из src (tsx), и из dist (node).
const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

async function main() {
  const sql = postgres(env.databaseUrl, { prepare: false, max: 1 });

  try {
    const db = drizzle(sql);

    console.log(`▶ Применение миграций из ${migrationsFolder} ...`);
    await migrate(db, { migrationsFolder });
    console.log('✔ Миграции применены.');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error('✖ Ошибка применения миграций:', err);
  process.exitCode = 1;
});
