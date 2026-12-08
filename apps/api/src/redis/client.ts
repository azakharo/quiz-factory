import 'dotenv/config';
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

redis.on('error', (err: Error) => {
  // Логируем, но не роняем процесс: BullMQ сам ретраит подключения.
  console.error('[redis] connection error:', err.message);
});

/** Пинг Redis — используется в `/health`. */
export async function pingRedis(): Promise<boolean> {
  try {
    const res = await redis.ping();
    return res === 'PONG';
  } catch {
    return false;
  }
}

/** Корректное закрытие подключения (вызывается на graceful shutdown). */
export async function closeRedis(): Promise<void> {
  await redis.quit();
}
