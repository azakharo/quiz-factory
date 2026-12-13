/**
 * HTTP-транспорт для LLM-клиента (Этап 4).
 *
 * Аналогичен `modules/topics/discovery/http-transport.ts`: вынесенный
 * контракт, чтобы LLM-клиент тестировался с моком fetch независимо от сети.
 *
 * Сигнатура чуть шире discovery-транспорта: нужны метод (POST) и тело запроса,
 * а также чтение JSON-ответа — провайдеры отдают JSON. Статус и заголовки
 * доступны для диагностики ретраев (429/5xx).
 */

export interface HttpResponse {
  ok: boolean;
  status: number;
  /** HTTP-заголовки (lowercase-ключи) — нужны для诊断тики rate-limit/ retry-after. */
  headers: Record<string, string>;
  text: () => Promise<string>;
}

/** Контракт HTTP-запроса — абстрагирует fetch, чтобы тесты могли подменять транспорт. */
export type HttpPost = (
  url: string,
  init: { method?: 'POST'; headers?: Record<string, string>; body: string } & Record<
    string,
    unknown
  >,
) => Promise<HttpResponse>;

/** Части мультимодального user-сообщения (OpenAI vision-формат). */
export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/** Минимальный тип тела запроса Chat Completions (OpenAI-совместимый; провайдер работает по JSON Schema в `response_format`). */
export interface ChatCompletionRequestBody {
  model: string;
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string | ChatContentPart[];
  }>;
  temperature?: number;
  response_format?: {
    type: 'json_schema';
    json_schema: { name: string; strict: boolean; schema: object };
  };
}

/** Обёртка над глобальным fetch с сигнатурой HttpPost (для DI в тестах). */
export const globalFetchPost: HttpPost = async (url, init) => {
  const res = await fetch(url, init as RequestInit);
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  return {
    ok: res.ok,
    status: res.status,
    headers,
    text: () => res.text(),
  };
};

/** Создаёт тело ошибки из HTTP-ответа LLM-провайдера (для лога/диагностики). */
export async function describeHttpError(res: HttpResponse, providerName = 'LLM'): Promise<string> {
  const body = await res.text().catch(() => '');
  const snippet = body.length > 300 ? `${body.slice(0, 300)}…` : body;
  return `${providerName} HTTP ${res.status}: ${snippet}`;
}
