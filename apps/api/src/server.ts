import './config/load-env.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { env } from './config/env.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerSchemaProvider } from './plugins/schema.js';
import { registerHealthRoute } from './plugins/health.js';
import { registerModules } from './modules/index.js';

/**
 * Создание и конфигурация инстанса Fastify (каркас backend API, Этап 2).
 *
 * Плагины:
 *   - cors (разрешает запросы с фронтенда Vite, порт по умолчанию 5173)
 *   - helmet (базовые security-заголовки)
 *   - единый error-handler
 *   - TypeBox как провайдер JSON Schema-валидации
 *
 * Возвращает сконфигурированный, но ещё не запущенный инстанс —
 * запуск и graceful-shutdown выполняются в `bootstrap()`.
 */
export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.isProd ? 'info' : 'debug',
      transport: env.isProd
        ? undefined
        : { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', singleLine: false } },
    },
    ajv: {
      customOptions: {
        // TypeBox уже генерирует строгие схемы; убираем лишние coercion-эвристики.
        strict: true,
      },
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Безопасность.
  await app.register(helmet, {
    // Отключаем CSP-заголовки для API (предназначены для HTML-страниц);
    // фронтенд их получит из Nginx/Vite.
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: env.isProd ? false : true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Слой валидации и обработки ошибок.
  registerSchemaProvider(app);
  registerErrorHandler(app);

  // Базовый healthcheck.
  registerHealthRoute(app);

  // Доменные модули (префиксы зарегистрированы, роуты подключаются на след. этапах).
  await registerModules(app);

  return app;
}

/**
 * Запуск сервера с graceful-shutdown по SIGINT/SIGTERM.
 *
 * Закрывает Fastify, освобождает пул postgres и подключение Redis.
 */
export async function bootstrap(): Promise<void> {
  const app = await buildApp();

  // Фоновый воркер генерации опросников (Этап 5). В тестах не запускается:
  // `buildApp()` создаёт только HTTP-инстанс.
  const { startGenerationWorker } = await import('./jobs/generation/worker.js');
  startGenerationWorker({ logger: app.log });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Graceful shutdown initiated');
    try {
      await app.close();
    } finally {
      // Останавливаем воркер/очередь генерации, затем Redis и postgres.
      const { closeGenerationWorker } = await import('./jobs/generation/worker.js');
      const { closeGenerationQueue } = await import('./jobs/generation/queue.js');
      await closeGenerationWorker();
      await closeGenerationQueue();
      const { closeRedis } = await import('./redis/client.js');
      const { pgClient } = await import('./db/client.js');
      await closeRedis();
      await pgClient.end();
      app.log.info('Shutdown complete');
      process.exit(0);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ port: env.apiPort, host: env.apiHost });
    app.log.info(`API listening on http://${env.apiHost}:${env.apiPort}`);
  } catch (err) {
    app.log.error({ err }, 'Failed to start server');
    process.exit(1);
  }
}

// Запуск только при прямом вызове файла (не при импорте в тестах).
// Используем pathToFileURL для кросс-платформенной и tsx-совместимой проверки:
// сравнение `file://...` строк на Windows иначе даёт ложное несовпадение.
import { pathToFileURL } from 'node:url';
const isMainEntry = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isMainEntry) {
  void bootstrap();
}
