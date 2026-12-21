import { describe, it, expect } from 'vitest';
import { createLlmClient, LlmClientError, type LlmClientDeps } from './client.js';
import type { HttpPost, HttpResponse } from './transport.js';
import type { QuizFormat } from '../db/schema.js';

const smId = '550e8400-e29b-41d4-a716-446655440000';

/** Успешный single_choice-ответ (3 вопроса — минимум). */
function successBody(): object {
  const q = {
    text: 'Q',
    options: [
      { kind: 'plain', text: 'A' },
      { kind: 'plain', text: 'B' },
    ],
    correctOption: 0,
    difficulty: 'medium',
    explanation: 'exp',
    mediaUrl: null,
    sourceMaterialId: smId,
    sourceQuote: 'quote',
  };
  return {
    choices: [
      {
        message: {
          content: JSON.stringify({ format: 'fact_quiz', questions: [q, { ...q }, { ...q }] }),
        },
      },
    ],
  };
}

function okResponse(body: object): HttpResponse {
  return {
    ok: true,
    status: 200,
    headers: { 'content-type': 'application/json' },
    text: async () => JSON.stringify(body),
  };
}

function errResponse(
  status: number,
  body: string,
  headers: Record<string, string> = {},
): HttpResponse {
  return {
    ok: false,
    status,
    headers: { 'content-type': 'application/json', ...headers },
    text: async () => body,
  };
}

/** Мок транспорта: возвращает заданные ответы по порядку вызова. */
function makeMock(responses: Array<HttpResponse | Error>): HttpPost & { callCount: number } {
  let i = 0;
  const fn = async (): Promise<HttpResponse> => {
    const r = responses[i];
    i++;
    if (r === undefined) {
      throw new Error('mock: no more responses');
    }
    if (r instanceof Error) throw r;
    return r;
  };
  const wrapper = fn as unknown as HttpPost & { callCount: number };
  // Object.assign копирует геттеры как значения; defineProperty сохраняет геттер.
  Object.defineProperty(wrapper, 'callCount', {
    get: () => i,
    enumerable: true,
    configurable: true,
  });
  return wrapper;
}

function makeDeps(httpPost: HttpPost, overrides: Partial<LlmClientDeps> = {}): LlmClientDeps {
  return {
    httpPost,
    provider: 'openrouter',
    apiKey: 'test-key',
    baseUrl: 'https://test.openrouter/api/v1',
    model: 'test-model',
    timeoutMs: 5000,
    maxRetries: 2,
    shouldAbort: () => false,
    sleepFn: async () => undefined,
    ...overrides,
  };
}

const FMT = 'fact_quiz' as QuizFormat;

describe('createLlmClient — happy path', () => {
  it('парсит успешный ответ и возвращает валидированный LlmQuizResponse', async () => {
    const http = makeMock([okResponse(successBody())]);
    const client = createLlmClient(makeDeps(http));
    const result = await client.generate({ format: FMT, system: 'sys', user: 'usr' });
    expect(result.response.format).toBe('fact_quiz');
    expect(result.response.questions).toHaveLength(3);
    expect(result.response.questions[0]?.sourceMaterialId).toBe(smId);
  });
});

describe('createLlmClient — конфигурация', () => {
  it('бросает, если API-ключ не задан', async () => {
    const http = makeMock([okResponse(successBody())]);
    const client = createLlmClient(makeDeps(http, { apiKey: '' }));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /OPENROUTER_API_KEY/,
    );
  });

  it('для RouterAI требует ROUTERAI_API_KEY', async () => {
    const http = makeMock([okResponse(successBody())]);
    const client = createLlmClient(makeDeps(http, { provider: 'routerai', apiKey: '' }));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /ROUTERAI_API_KEY/,
    );
  });
});

describe('createLlmClient — ретраи', () => {
  it('ретраит на 429 и затем успех', async () => {
    const http = makeMock([
      errResponse(429, '{"error":"rate"}', { 'retry-after': '0' }),
      okResponse(successBody()),
    ]);
    const client = createLlmClient(makeDeps(http, { maxRetries: 3 }));
    const result = await client.generate({ format: FMT, system: 's', user: 'u' });
    expect(result.response.questions).toHaveLength(3);
    expect(http.callCount).toBe(2);
  });

  it('ретраит на 500 и затем успех', async () => {
    const http = makeMock([errResponse(503, 'boom'), okResponse(successBody())]);
    const client = createLlmClient(makeDeps(http, { maxRetries: 3 }));
    const result = await client.generate({ format: FMT, system: 's', user: 'u' });
    expect(result.response.questions).toHaveLength(3);
    expect(http.callCount).toBe(2);
  });

  it('НЕ ретраит на 400 (ошибка запроса)', async () => {
    const http = makeMock([errResponse(400, '{"error":"bad"}')]);
    const client = createLlmClient(makeDeps(http, { maxRetries: 3 }));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(/400/);
    expect(http.callCount).toBe(1);
  });

  it('НЕ ретраит на 401 (ошибка авторизации)', async () => {
    const http = makeMock([errResponse(401, '{"error":"no key"}')]);
    const client = createLlmClient(makeDeps(http, { maxRetries: 3 }));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(/401/);
    expect(http.callCount).toBe(1);
  });

  it('ретраит maxRetries раз, затем бросает', async () => {
    const http = makeMock([
      errResponse(500, 'boom'),
      errResponse(500, 'boom'),
      errResponse(500, 'boom'),
    ]);
    const client = createLlmClient(makeDeps(http, { maxRetries: 2 }));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(/500/);
    // maxRetries=2 → 1 начальный + 2 ретрая = 3 вызова.
    expect(http.callCount).toBe(3);
  });

  it('ретраит на сетевой ошибке (fetch throw)', async () => {
    const http = makeMock([
      new TypeError('fetch failed'),
      new TypeError('fetch failed'),
      new TypeError('fetch failed'),
    ]);
    const client = createLlmClient(makeDeps(http, { maxRetries: 2 }));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /retries/,
    );
    expect(http.callCount).toBe(3);
  });
});

describe('createLlmClient — парсинг', () => {
  it('бросает, если тело не JSON', async () => {
    const http = makeMock([
      okResponse({ choices: [{ message: { content: 'not-json' } }] } as object),
    ]);
    const client = createLlmClient(makeDeps(http));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /not valid JSON/,
    );
  });

  it('бросает, если choices пуст', async () => {
    const http = makeMock([okResponse({ choices: [] })]);
    const client = createLlmClient(makeDeps(http));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /empty choices/,
    );
  });

  it('бросает, если content отсутствует', async () => {
    const http = makeMock([okResponse({ choices: [{ message: {} }] })]);
    const client = createLlmClient(makeDeps(http));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /content/,
    );
  });

  it('бросает LlmClientError на невалидный ответ (валидатор)', async () => {
    const http = makeMock([
      okResponse({
        choices: [{ message: { content: JSON.stringify({ format: 'fact_quiz', questions: [] }) } }],
      }),
    ]);
    const client = createLlmClient(makeDeps(http));
    await expect(client.generate({ format: FMT, system: 's', user: 'u' })).rejects.toThrow(
      /validation/,
    );
  });
});

describe('createLlmClient — тело запроса', () => {
  it('передаёт model, messages, response_format с json_schema', async () => {
    interface Captured {
      url: string;
      body: string;
      headers: Record<string, string>;
    }
    const captured: Captured[] = [];
    const http: HttpPost = async (url, init) => {
      captured.push({
        url,
        body: init.body,
        headers: init.headers ?? {},
      });
      return okResponse(successBody());
    };
    const client = createLlmClient(makeDeps(http, { apiKey: 'secret-key' }));
    await client.generate({ format: FMT, system: 'SYS', user: 'USR' });
    const cap = captured[0];
    expect(cap).toBeDefined();
    expect(cap?.url).toBe('https://test.openrouter/api/v1/chat/completions');
    const parsed = JSON.parse(cap?.body ?? '{}');
    expect(parsed.model).toBe('test-model');
    expect(parsed.messages).toEqual([
      { role: 'system', content: 'SYS' },
      { role: 'user', content: 'USR' },
    ]);
    expect(parsed.response_format.type).toBe('json_schema');
    expect(parsed.response_format.json_schema.strict).toBe(true);
    expect(parsed.response_format.json_schema.name).toBe('quiz_questions');
    expect(cap?.headers.authorization).toBe('Bearer secret-key');
    expect(cap?.headers['content-type']).toBe('application/json');
  });

  it('добавляет image_url-части для мультимодальной генерации', async () => {
    const captured: string[] = [];
    const http: HttpPost = async (_url, init) => {
      captured.push(init.body);
      return okResponse(successBody());
    };
    const client = createLlmClient(makeDeps(http, { apiKey: 'secret-key' }));
    await client.generate({
      format: FMT,
      system: 'SYS',
      user: 'USR',
      images: [{ url: 'https://example.com/a.png', materialId: smId, label: 'Схема' }],
    });
    const messages = JSON.parse(captured[0] ?? '{}').messages as Array<{
      role: string;
      content: unknown;
    }>;
    expect(messages[0]).toEqual({ role: 'system', content: 'SYS' });
    const userContent = messages[1]?.content;
    expect(Array.isArray(userContent)).toBe(true);
    const parts = userContent as Array<Record<string, unknown>>;
    expect(parts[0]).toEqual({ type: 'text', text: 'USR' });
    expect(parts).toContainEqual({
      type: 'image_url',
      image_url: { url: 'https://example.com/a.png' },
    });
    expect(parts.some((p) => typeof p['text'] === 'string' && p['text'].includes(smId))).toBe(
      true,
    );
  });

  it('переключается на RouterAI: URL, model и ключ провайдера', async () => {
    const captured: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
    const http: HttpPost = async (url, init) => {
      captured.push({ url, body: init.body, headers: init.headers ?? {} });
      return okResponse(successBody());
    };
    const client = createLlmClient(
      makeDeps(http, {
        provider: 'routerai',
        apiKey: 'router-key',
        baseUrl: 'https://routerai.ru/api/v1',
        model: 'deepseek/deepseek-v4.1-flash-1017',
      }),
    );
    await client.generate({ format: FMT, system: 'SYS', user: 'USR' });
    const cap = captured[0];
    expect(cap?.url).toBe('https://routerai.ru/api/v1/chat/completions');
    expect(JSON.parse(cap?.body ?? '{}').model).toBe('deepseek/deepseek-v4.1-flash-1017');
    expect(cap?.headers.authorization).toBe('Bearer router-key');
  });
});

describe('LlmClientError', () => {
  it('хранит statusCode и cause', () => {
    const err = new LlmClientError('boom', { statusCode: 429, cause: new Error('x') });
    expect(err.message).toBe('boom');
    expect(err.statusCode).toBe(429);
    expect(err.cause).toBeInstanceOf(Error);
    expect(err.name).toBe('LlmClientError');
  });

  it('без опций не падает', () => {
    const err = new LlmClientError('plain');
    expect(err.message).toBe('plain');
    expect(err.statusCode).toBeUndefined();
    expect(err.cause).toBeUndefined();
  });
});
