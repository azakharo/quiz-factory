import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit запускается с cwd=`apps/api`, поэтому путь к единственному `.env`
// вычисляем от файла конфига (а не от cwd). См. `src/config/load-env.ts`.
config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../.env') });

// Конфигурация drizzle-kit для генерации миграций и push-схемы.
// БД: PostgreSQL 16 (см. ADR §2). Источник схем — src/db/schema.ts.
const dbUrl = process.env.DATABASE_URL ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: dbUrl,
  },
  // Эмитирует каждый SQL-оператор отдельной инструкцией — нужно для корректного
  // применения DDL в транзакции на PostgreSQL.
  breakpoints: true,
  verbose: true,
  strict: true,
});
