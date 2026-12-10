import { defineConfig } from 'vitest/config';

/**
 * Vitest для `apps/web` (Этап 11).
 *
 * Тестируются только чистые функции (история игрока, машина прохождения,
 * подписи прогресса): DOM и браузерные API не нужны, поэтому окружение node,
 * а `localStorage` подменяется адаптером внутри тестов.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
