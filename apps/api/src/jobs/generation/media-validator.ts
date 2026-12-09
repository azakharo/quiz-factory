/**
 * Проверка доступности медиа-URL (подэтап `validating_media`, Этап 5).
 *
 * Использует HEAD-запрос с таймаутом. Любая сетевая ошибка/таймаут/не-2xx
 * трактуется как «недоступно», чтобы пайплайн мог подставить fallback
 * (изображение из материалов темы) или null, а не падать целиком.
 *
 * Транспорт вынесен в контракт `HttpHead` для DI в тестах.
 */

import type { MediaValidator } from './types.js';

export interface HttpResponseMeta {
  ok: boolean;
  status: number;
}

export type HttpHead = (url: string) => Promise<HttpResponseMeta>;

/** Таймаут HEAD-запроса: недоступный хост не должен вешать подэтап. */
const HEAD_TIMEOUT_MS = 5_000;

/** Обёртка над fetch с методом HEAD. */
export const globalFetchHead: HttpHead = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEAD_TIMEOUT_MS);
  timer.unref();
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    return { ok: res.ok, status: res.status };
  } finally {
    clearTimeout(timer);
  }
};

/** Фабрика валидатора с подменяемым транспортом. */
export function createMediaValidator(deps: { httpHead?: HttpHead } = {}): MediaValidator {
  const httpHead = deps.httpHead ?? globalFetchHead;
  return {
    async isAvailable(url: string): Promise<boolean> {
      try {
        const res = await httpHead(url);
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
