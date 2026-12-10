#!/bin/sh
# Entrypoint продакшен-контейнера API.
#
# 1. Применяет миграции Drizzle (`drizzle/` скопирован в /app/drizzle).
# 2. Опционально наполняет БД seed-данными (SEED_ON_START=true).
# 3. Запускает Fastify + BullMQ worker.
#
# Переменные окружения задаются в docker-compose.yml / .env.production.

set -e

echo "[api] Применяю миграции базы данных..."
node dist/db/migrate.js

if [ "${SEED_ON_START:-false}" = "true" ]; then
  echo "[api] Наполняю базу seed-данными (SEED_ON_START=true)..."
  node dist/db/seed.js || echo "[api] Seed завершился с ошибкой — продолжаю запуск."
fi

echo "[api] Запускаю сервер..."
exec node dist/server.js
