import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Конфигурация Vite для SPA «Фабрики опросников» (Этап 9).
 *
 * - `envDir` указывает на корень репозитория: единственный `.env` лежит там
 *   (та же договорённость, что и у backend, см. AGENTS.md).
 * - В dev-режиме `/api/*` проксируется на Fastify; префикс `/api` срезается,
 *   потому что backend регистрирует маршруты в корне (`/topics`, `/quizzes`, ...).
 *   В продакшене тот же контракт держит Nginx (Этап 13).
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, '');
  const apiPort = env['API_PORT'] || '4000';
  const apiTarget = env['API_PROXY_TARGET'] || `http://localhost:${apiPort}`;
  const webPort = Number.parseInt(env['WEB_PORT'] || '5173', 10);

  return {
    plugins: [react(), tailwindcss()],
    envDir: repoRoot,
    server: {
      port: webPort,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
    preview: {
      port: webPort,
    },
  };
});
