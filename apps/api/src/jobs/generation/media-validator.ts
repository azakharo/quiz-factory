/**
 * Проверка доступности медиа-URL (подэтап `validating_media`, Этап 5).
 *
 * Использует GET с заголовком `Range: bytes=0-0` и обрывает соединение сразу
 * после получения заголовков: тело не скачивается.
 *
 * Почему не HEAD: часть CDN (например, habrastorage.org) на HEAD не отвечает
 * или отвечает таймаутом, хотя обычный GET отдаёт 200. HEAD-проверка давала
 * ложные «недоступно» и ломала fallback для картинок темы.
 *
 * Любая сетевая ошибка/таймаут/не-2xx трактуется как «недоступно», чтобы
 * пайплайн мог подставить fallback (изображение из материалов темы) или null,
 * а не падать целиком.
 */

import type { MediaValidator } from './types.js';

export interface HttpResponseMeta {
  ok: boolean;
  status: number;
}

export type HttpProbe = (url: string) => Promise<HttpResponseMeta>;

/** Таймаут запроса: недоступный хост не должен вешать подэтап. */
const PROBE_TIMEOUT_MS = 5_000;

/** Проверка доступности: GET заголовков без скачивания тела. */
export const globalFetchProbe: HttpProbe = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  timer.unref();
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { range: 'bytes=0-0' },
      signal: controller.signal,
    });
    // fetch резолвится по заголовкам — тело не нужно, рвём поток.
    controller.abort();
    return { ok: res.ok, status: res.status };
  } finally {
    clearTimeout(timer);
  }
};

/** Фабрика валидатора с подменяемым транспортом. */
export function createMediaValidator(deps: { httpProbe?: HttpProbe } = {}): MediaValidator {
  const httpProbe = deps.httpProbe ?? globalFetchProbe;
  return {
    async isAvailable(url: string): Promise<boolean> {
      try {
        const res = await httpProbe(url);
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
