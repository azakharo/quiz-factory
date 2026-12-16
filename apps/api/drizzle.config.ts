import { env } from './src/config/env.js';
import { defineConfig } from 'drizzle-kit';

// Единственный `.env` в корне репозитория загружается через `src/config/env.ts`
// (тот же путь, что и у backend — см. `src/config/load-env.ts`).
const dbUrl = env.databaseUrl;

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
