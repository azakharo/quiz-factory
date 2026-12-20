/**
 * HTTP-транспорт — общий контракт для всех discovery-клиентов (Habr, Wikipedia,
 * Wikimedia Commons).
 *
 * Вынесен отдельно, чтобы клиенты не зависели друг от друга и могли
 * тестироваться с моком fetch независимо.
 */

/** Контракт HTTP GET — абстрагирует fetch, чтобы тесты могли подменять транспорт. */
export type HttpGet = (
  url: string,
  init?: { headers?: Record<string, string> },
) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  /** Бинарное тело (нужно для сравнения изображений по контенту). */
  arrayBuffer?: () => Promise<ArrayBuffer>;
}>;

/**
 * Таймаут одного внешнего GET. Без него зависший Habr/Wikipedia/картинка
 * держит `POST /topics/refresh` бесконечно и запрос рвётся по таймауту
 * клиента, хотя сервер продолжает работу.
 */
export const DISCOVERY_HTTP_TIMEOUT_MS = 15_000;

/** Обёртка над глобальным fetch с сигнатурой HttpGet (для DI в тестах). */
export const globalFetch: HttpGet = async (url, init) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(DISCOVERY_HTTP_TIMEOUT_MS) });
  return {
    ok: res.ok,
    status: res.status,
    text: () => res.text(),
    arrayBuffer: () => res.arrayBuffer(),
  };
};
