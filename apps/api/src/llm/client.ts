/**
 * Клиент LLM-провайдера (Этап 4, ADR §2 / §3.2).
 *
 * Поддерживает два OpenAI-совместимых провайдера — OpenRouter и RouterAI.
 * Активный провайдер задаётся `LLM_PROVIDER` (`openrouter` | `routerai`),
 * см. `config/env.ts`.
 *
 * Использует Chat Completions API (`/chat/completions`) с
 * `response_format: { type: 'json_schema', json_schema: {...} }` —
 * Structured Outputs.
 *
 * Retry-логика:
 *   - повторяем только на сетевых ошибках и HTTP 408/429/5xx;
 *   - учитываем `Retry-After` (с cap), иначе экспоненциальный backoff;
 *   - 4xx (кроме 408/429) НЕ ретраим — это ошибка запроса/авторизации.
 *
 * Конфигурация берётся из `env` (провайдер, модель, base url, timeout, retries).
 * Транспорт `HttpPost` подменяется моком в тестах (DI), как и в discovery.
 */

import { env, getLlmProviderConfig, type LlmProvider } from '../config/env.js';
import { QUIZ_RESPONSE_SCHEMA_NAME, quizResponseSchema, type LlmQuizResponse } from './schemas.js';
import {
  describeHttpError,
  globalFetchPost,
  type ChatCompletionRequestBody,
  type ChatContentPart,
  type HttpPost,
} from './transport.js';
import { validateLlmResponse } from './validator.js';
import type { QuizFormat } from '../db/schema.js';

/** Базовый бэкофф между ретраями (мс) — удваивается на каждой попытке. */
const BASE_BACKOFF_MS = 1_000;
/** Максимальный бэкофф (cap) — даже если Retry-After больше. */
const MAX_BACKOFF_MS = 30_000;
/** Минимальный бэкофф — даже если Retry-After = 0. */
const MIN_BACKOFF_MS = 500;

/** Ошибка LLM-вызова — несёт HTTP-статус для диагностики ретраев. */
export class LlmClientError extends Error {
  readonly statusCode?: number;
  override readonly cause?: unknown;
  /** Явно помечает, что ошибку НЕ надо ретраить (парсинг/валидация/авторизация). */
  readonly retryable: boolean;
  constructor(
    message: string,
    opts?: { statusCode?: number; cause?: unknown; retryable?: boolean },
  ) {
    super(message);
    this.name = 'LlmClientError';
    if (opts?.statusCode !== undefined) this.statusCode = opts.statusCode;
    if (opts?.cause !== undefined) this.cause = opts.cause;
    // retryable по умолчанию true для сетевых/5xx и false для 4xx и парсинга.
    this.retryable = opts?.retryable ?? true;
  }
}

/** Параметры вызова LLM. */
export interface GenerateRequest {
  format: QuizFormat;
  system: string;
  user: string;
  temperature?: number;
  /**
   * Изображения для мультимодальной генерации (visual_guess): уходят в
   * user-сообщение как image_url-части в том же порядке, что и материалы
   * `kind=image` в промпте.
   */
  images?: Array<{ url: string; materialId: string; label: string }>;
  /**
   * Минимально ожидаемое число вопросов в ответе. По умолчанию
   * `MIN_QUESTIONS_PER_FORMAT`; перегенерация передаёт фактически запрошенное
   * количество (может быть меньше 3, если часть вопросов уже подтверждена).
   */
  minQuestions?: number;
}

/** Результат генерации: валидный ответ + предупреждения валидатора (для лога). */
export interface GenerateResult {
  response: LlmQuizResponse;
  warnings: string[];
}

/** Зависимости клиента (для DI в тестах). */
export interface LlmClientDeps {
  httpPost?: HttpPost;
  /** Провайдер. По умолчанию — `env.llmProvider` (из `LLM_PROVIDER`). */
  provider?: LlmProvider;
  /** Переопределение base URL (для прокси/тестов). По умолчанию — из конфига провайдера. */
  baseUrl?: string;
  /** Переопределение модели. По умолчанию — модель выбранного провайдера. */
  model?: string;
  /** Переопределение API-ключа. По умолчанию — ключ выбранного провайдера. */
  apiKey?: string;
  /** Переопределение timeout (мс). По умолчанию — env.llmTimeoutMs. */
  timeoutMs?: number;
  /** Переопределение max retries. По умолчанию — env.llmMaxRetries. */
  maxRetries?: number;
  /** Сигнал «прервать ретраи» (для тестов; в проде не используется). */
  shouldAbort?: () => boolean;
  /** Сон между ретраями (DI для тестов: no-op ускоряет suite). По умолчанию — реальный setTimeout. */
  sleepFn?: (ms: number) => Promise<void>;
}

export interface LlmClient {
  /** Выполнить запрос к активному LLM-провайдеру и вернуть валидированный ответ. */
  generate(req: GenerateRequest): Promise<GenerateResult>;
}

/** Фабрика клиента с дефолтной конфигурацией из env. */
export function createLlmClient(deps: LlmClientDeps = {}): LlmClient {
  const httpPost = deps.httpPost ?? globalFetchPost;
  const providerConfig = getLlmProviderConfig(deps.provider);
  const baseUrl = deps.baseUrl ?? providerConfig.baseUrl;
  const model = deps.model ?? providerConfig.model;
  const apiKey = deps.apiKey ?? providerConfig.apiKey;
  const timeoutMs = deps.timeoutMs ?? env.llmTimeoutMs;
  const maxRetries = deps.maxRetries ?? env.llmMaxRetries;
  const shouldAbort = deps.shouldAbort ?? (() => false);
  const sleepFn = deps.sleepFn ?? sleep;

  return {
    async generate(req): Promise<GenerateResult> {
      if (!apiKey) {
        throw new LlmClientError(`${providerConfig.apiKeyEnvVar} is not configured`, {
          retryable: false,
        });
      }

      const body = buildRequestBody(req, model);
      const url = `${baseUrl}/chat/completions`;

      let lastError: unknown = null;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (shouldAbort()) {
          throw new LlmClientError('aborted by caller', { retryable: false });
        }
        try {
          const res = await callOnce(httpPost, url, apiKey, body, timeoutMs);
          if (res.ok) {
            // Парсинг и валидация — не ретраятся: модель вернёт то же самое.
            const parsed = await parseCompletionResponse(res.text, providerConfig.displayName);
            const validation = validateLlmResponse(parsed, req.format, {
              minQuestions: req.minQuestions,
            });
            if (!validation.ok || !validation.response) {
              throw new LlmClientError(
                `LLM response failed validation: ${validation.errors.join('; ')}`,
                { retryable: false },
              );
            }
            return { response: validation.response, warnings: validation.warnings };
          }

          // HTTP-ошибка — решаем, ретраить ли (408/429/5xx ретраим).
          const retryable = isRetryableStatus(res.status);
          lastError = new LlmClientError(await describeHttpError(res, providerConfig.displayName), {
            statusCode: res.status,
            retryable,
          });
          if (!retryable || attempt === maxRetries) {
            throw lastError;
          }
          await sleepFn(backoffMs(res.headers, attempt));
        } catch (err) {
          lastError = err;
          // LlmClientError с retryable=false (парсинг/валидация/4xx) — пробрасываем сразу.
          if (err instanceof LlmClientError && !err.retryable) {
            throw err;
          }
          if (attempt === maxRetries) {
            throw new LlmClientError(
              `LLM call failed after ${maxRetries} retries: ${err instanceof Error ? err.message : String(err)}`,
              { cause: err, retryable: false },
            );
          }
          await sleepFn(backoffMs({}, attempt));
        }
      }
      // Не должны сюда дойти, но TS требует return.
      throw new LlmClientError('LLM call failed (unreachable)', {
        cause: lastError,
        retryable: false,
      });
    },
  };
}

/** Формирует тело запроса Chat Completions со structured output. */
function buildRequestBody(req: GenerateRequest, model: string): ChatCompletionRequestBody {
  const userContent: ChatContentPart[] = [{ type: 'text', text: req.user }];
  if (req.images && req.images.length > 0) {
    userContent.push({
      type: 'text',
      text: '\nПриложенные изображения (в порядке материалов kind=image):',
    });
    for (const image of req.images) {
      userContent.push({
        type: 'text',
        text: `Изображение для материала ${image.materialId}: ${image.label}`,
      });
      userContent.push({ type: 'image_url', image_url: { url: image.url } });
    }
  }

  return {
    model,
    messages: [
      { role: 'system', content: req.system },
      {
        role: 'user',
        content: req.images && req.images.length > 0 ? userContent : req.user,
      },
    ],
    temperature: req.temperature ?? 0.4,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: QUIZ_RESPONSE_SCHEMA_NAME,
        strict: true,
        schema: quizResponseSchema as object,
      },
    },
  };
}

/** Один HTTP-вызов с таймаутом (AbortController). */
async function callOnce(
  httpPost: HttpPost,
  url: string,
  apiKey: string,
  body: ChatCompletionRequestBody,
  timeoutMs: number,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref();
  try {
    return await httpPost(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      // AbortController поддерживается нативным fetch; в моке игнорируется.
      signal: controller.signal,
    } as Record<string, unknown> & {
      method: 'POST';
      headers: Record<string, string>;
      body: string;
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Парсит тело Chat Completions-ответа, достаёт JSON из `choices[0].message.content`. */
async function parseCompletionResponse(
  textFn: () => Promise<string>,
  providerName: string,
): Promise<unknown> {
  const raw = await textFn();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new LlmClientError(`${providerName} returned non-JSON body: ${raw.slice(0, 200)}`, {
      cause: err,
      retryable: false,
    });
  }
  if (!isObjectRecord(parsed)) {
    throw new LlmClientError(`${providerName} response: expected object`, { retryable: false });
  }
  const choices = parsed['choices'];
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new LlmClientError(`${providerName} response: empty choices`, { retryable: false });
  }
  const first = choices[0];
  if (!isObjectRecord(first)) {
    throw new LlmClientError(`${providerName} response: malformed choice[0]`, { retryable: false });
  }
  const message = first['message'];
  if (!isObjectRecord(message)) {
    throw new LlmClientError(`${providerName} response: missing message`, { retryable: false });
  }
  const content = message['content'];
  if (typeof content !== 'string') {
    throw new LlmClientError(`${providerName} response: missing content`, { retryable: false });
  }
  try {
    return JSON.parse(content);
  } catch (err) {
    throw new LlmClientError(`LLM content is not valid JSON: ${content.slice(0, 200)}`, {
      cause: err,
      retryable: false,
    });
  }
}

function isObjectRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status < 600);
}

/** Считает задержку перед следующей попыткой: Retry-After (если есть) или экспонента. */
function backoffMs(headers: Record<string, string>, attempt: number): number {
  const retryAfter = headers['retry-after'];
  if (retryAfter) {
    const seconds = Number.parseFloat(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(MAX_BACKOFF_MS, Math.max(MIN_BACKOFF_MS, Math.round(seconds * 1000)));
    }
  }
  const exp = BASE_BACKOFF_MS * 2 ** attempt;
  return Math.min(MAX_BACKOFF_MS, Math.max(MIN_BACKOFF_MS, exp));
}

function sleep(ms: number): Promise<void> {
  // Не вызываем unref(): таймер ретрая должен удерживать event loop,
  // иначе процесс может завершиться во время ожидания повторной попытки.
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
