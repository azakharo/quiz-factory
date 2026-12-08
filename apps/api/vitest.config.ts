import { defineConfig } from 'vitest/config';

/**
 * Конфигурация vitest для `apps/api` (появляется на Этапе 3 — первые тесты:
 * discovery-формула, клиенты Reddit/Wikipedia и кэш-фоллбэк).
 *
 * Использует Node-окружение (тесты не зависят от DOM).
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Чистый вывод: один файл на строку.
    reporters: 'default',
  },
});
