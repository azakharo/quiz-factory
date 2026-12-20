import axios from 'axios';
import type { ApiErrorBody } from '@quiz-factory/shared';

/**
 * HTTP-слой приложения (Этап 9).
 *
 * Единственная точка, где известен транспорт: базовый URL, таймаут и форма
 * ошибок. Всё остальное (кэш, поллинг, инвалидация) живёт в TanStack Query.
 *
 * Базовый URL `/api` держится двумя конфигурациями: Vite proxy в dev
 * (`vite.config.ts`) и Nginx в продакшене (Этап 13).
 */

const REQUEST_TIMEOUT_MS = 20_000;

/** Для `POST /topics/refresh`: живой парсинг Хабра + картинок дольше обычного запроса. */
export const REFRESH_REQUEST_TIMEOUT_MS = 120_000;

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api';

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

/** Нормализованная ошибка API: `status`, машиночитаемый `code` и сообщение. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function hasErrorBody(data: unknown): data is ApiErrorBody {
  if (typeof data !== 'object' || data === null) return false;
  const candidate = (data as { error?: unknown }).error;
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    typeof (candidate as { code?: unknown }).code === 'string' &&
    typeof (candidate as { message?: unknown }).message === 'string'
  );
}

/** Приводит любую ошибку транспорта к `ApiError` (формат backend — `{ error }`). */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    const body: unknown = error.response?.data;

    if (hasErrorBody(body)) {
      return new ApiError(status, body.error.code, body.error.message, body.error.details);
    }
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError(0, 'TIMEOUT', 'Превышено время ожидания ответа сервера');
    }
    if (status === 0) {
      return new ApiError(0, 'NETWORK_ERROR', 'Сервер API недоступен');
    }
    return new ApiError(status, `HTTP_${status}`, error.message);
  }

  return new ApiError(
    0,
    'UNKNOWN_ERROR',
    error instanceof Error ? error.message : 'Неизвестная ошибка',
  );
}

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(toApiError(error)),
);
