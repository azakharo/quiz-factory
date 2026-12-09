import '../config/load-env.js';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

const dbUrl = process.env.DATABASE_URL ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory';

// Пул соединений для запросов приложения.
// prepare=false — совместимо с транзакционными DDL в миграциях и упрощает отладку.
const queryClient = postgres(dbUrl, { prepare: false });

export const db = drizzle(queryClient, { schema });

export { schema };

// Сырой postgres-клиент нужен для эндпойнта /health (ping) и мигратора.
export const pgClient = queryClient;

export type Database = typeof db;
