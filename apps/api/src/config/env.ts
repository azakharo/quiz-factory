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

/** Поддерживаемые LLM-провайдеры (OpenAI-совместимый Chat Completions API). */
export type LlmProvider = 'openrouter' | 'routerai';

function parseLlmProvider(value: string | undefined): LlmProvider {
  if (value === undefined || value === '') return 'openrouter';
  if (value === 'openrouter' || value === 'routerai') return value;
  throw new Error(`Invalid LLM_PROVIDER value: "${value}" (expected "openrouter" or "routerai")`);
}

const apiPort = parsePort(process.env['API_PORT'], 4000);
const apiHost = process.env['API_HOST'] ?? '0.0.0.0';

export const env = {
  databaseUrl: process.env['DATABASE_URL'] ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory',
  redisUrl: process.env['REDIS_URL'] ?? 'redis://localhost:6379',
  llmProvider: parseLlmProvider(process.env['LLM_PROVIDER']),
  openRouterApiKey: process.env['OPENROUTER_API_KEY'] ?? '',
  openRouterModel: process.env['OPENROUTER_MODEL'] ?? 'google/gemini-2.5-flash',
  openRouterBaseUrl: process.env['OPENROUTER_BASE_URL'] ?? 'https://openrouter.ai/api/v1',
  routerAiApiKey: process.env['ROUTERAI_API_KEY'] ?? '',
  routerAiModel: process.env['ROUTERAI_MODEL'] ?? 'deepseek/deepseek-v4.1-flash',
  routerAiBaseUrl: process.env['ROUTERAI_BASE_URL'] ?? 'https://routerai.ru/api/v1',
  discoveryUserAgent:
    process.env['DISCOVERY_USER_AGENT'] ?? 'quiz-factory-bot/0.1 (discovery; +https://example.org)',
  llmTimeoutMs: parsePositiveInt(process.env['LLM_TIMEOUT_MS'], 60000),
  llmMaxRetries: parsePositiveInt(process.env['LLM_MAX_RETRIES'], 3),
  apiPort,
  apiHost,
  isProd: process.env['NODE_ENV'] === 'production',
} as const;

/** Параметры активного LLM-провайдера. */
export interface LlmProviderConfig {
  provider: LlmProvider;
  /** Имя env-переменной с ключом — для понятных ошибок конфигурации. */
  apiKeyEnvVar: 'OPENROUTER_API_KEY' | 'ROUTERAI_API_KEY';
  displayName: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}

/** Возвращает конфигурацию выбранного провайдера (по умолчанию — из `LLM_PROVIDER`). */
export function getLlmProviderConfig(provider: LlmProvider = env.llmProvider): LlmProviderConfig {
  if (provider === 'routerai') {
    return {
      provider,
      apiKeyEnvVar: 'ROUTERAI_API_KEY',
      displayName: 'RouterAI',
      apiKey: env.routerAiApiKey,
      model: env.routerAiModel,
      baseUrl: env.routerAiBaseUrl,
    };
  }
  return {
    provider,
    apiKeyEnvVar: 'OPENROUTER_API_KEY',
    displayName: 'OpenRouter',
    apiKey: env.openRouterApiKey,
    model: env.openRouterModel,
    baseUrl: env.openRouterBaseUrl,
  };
}

export type Env = typeof env;
