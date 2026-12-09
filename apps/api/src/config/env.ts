import './load-env.js';

/**
 * Типобезопасный слой конфигурации приложения.
 *
 * Загружает переменные окружения и приводит их к типизированному виду.
 * Значения по умолчанию соответствуют `docker-compose.dev.yml` и `.env.example`.
 * Используется во всех модулях backend вместо прямого обращения к `process.env`.
 */

function parsePort(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid port value: "${value}"`);
  }
  return parsed;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid positive int value: "${value}"`);
  }
  return parsed;
}

const apiPort = parsePort(process.env['API_PORT'], 4000);
const apiHost = process.env['API_HOST'] ?? '0.0.0.0';

export const env = {
  databaseUrl: process.env['DATABASE_URL'] ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory',
  redisUrl: process.env['REDIS_URL'] ?? 'redis://localhost:6379',
  openRouterApiKey: process.env['OPENROUTER_API_KEY'] ?? '',
  openRouterModel: process.env['OPENROUTER_MODEL'] ?? 'google/gemini-2.5-flash',
  openRouterBaseUrl: process.env['OPENROUTER_BASE_URL'] ?? 'https://openrouter.ai/api/v1',
  llmTimeoutMs: parsePositiveInt(process.env['LLM_TIMEOUT_MS'], 60000),
  llmMaxRetries: parsePositiveInt(process.env['LLM_MAX_RETRIES'], 3),
  apiPort,
  apiHost,
  isProd: process.env['NODE_ENV'] === 'production',
} as const;

export type Env = typeof env;
