import '../config/load-env.js';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';

/**
 * Redis-клиент для BullMQ (ADR §2).
 *
 * BullMQ требует "maxRetriesPerRequest = null", иначе очередь падает при
 * длительной недоступности Redis. Используется единый инстанс на приложение.
 */
export const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: false,
});

/** Окно, в течение которого повторы одной и той же ошибки не пишутся в лог. */
const ERROR_LOG_WINDOW_MS = 30_000;

/** Таймаут graceful-закрытия: `quit()` не должен вешать shutdown. */
const QUIT_TIMEOUT_MS = 2_000;

interface ErrorStats {
  /** Сколько повторов подавлено с момента последней записи в лог. */
  suppressed: number;
  lastLoggedAt: number;
}

const errorStats = new Map<string, ErrorStats>();

/** Ошибки во время закрытия соединения ожидаемы — не засоряем ими лог. */
let closing = false;

redis.on('error', (err: Error & { code?: string }) => {
  if (closing) return;

  const code = err.code ?? 'UNKNOWN';
  const now = Date.now();
  const prev = errorStats.get(code);

  // ioredis ретраит сам (retryStrategy), поэтому пачка одинаковых ошибок —
  // один инцидент, а не N строк в логе.
  if (prev && now - prev.lastLoggedAt < ERROR_LOG_WINDOW_MS) {
    prev.suppressed++;
    return;
  }

  const suppressed = prev?.suppressed ?? 0;
  errorStats.set(code, { suppressed: 0, lastLoggedAt: now });
  const suffix = suppressed > 0 ? ` (suppressed ${suppressed} repeats)` : '';
  console.warn(`[redis] ${new Date(now).toISOString()} ${code}: ${err.message}${suffix}`);
});

redis.on('ready', () => {
  if (errorStats.size === 0) return;

  const suppressed = [...errorStats.values()].reduce((sum, s) => sum + s.suppressed, 0);
  errorStats.clear();
  const suffix = suppressed > 0 ? ` (suppressed ${suppressed} repeats)` : '';
  console.warn(`[redis] reconnected${suffix}`);
});

/** Таймаут пинга в `/health`: healthcheck должен отвечать, а не ждать. */
const PING_TIMEOUT_MS = 500;

/** Пинг Redis — используется в `/health`. */
export async function pingRedis(): Promise<boolean> {
  // При `maxRetriesPerRequest: null` команда встаёт в offline-очередь и ждёт
  // реконнекта бесконечно — такой ответ для healthcheck бесполезен.
  if (redis.status !== 'ready') return false;

  try {
    const res = await Promise.race([
      redis.ping(),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`redis ping timeout after ${PING_TIMEOUT_MS}ms`)),
          PING_TIMEOUT_MS,
        );
        timer.unref();
      }),
    ]);
    return res === 'PONG';
  } catch {
    return false;
  }
}

/** Корректное закрытие подключения (вызывается на graceful shutdown). */
export async function closeRedis(): Promise<void> {
  closing = true;
  try {
    await Promise.race([
      redis.quit(),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`redis quit timeout after ${QUIT_TIMEOUT_MS}ms`)),
          QUIT_TIMEOUT_MS,
        );
        timer.unref();
      }),
    ]);
  } catch {
    // quit() не удался или не уложился в таймаут — рвём сокет принудительно,
    // чтобы shutdown процесса не завис.
    redis.disconnect();
  }
}
