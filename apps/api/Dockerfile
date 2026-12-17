# syntax=docker/dockerfile:1

# Продакшен-образ backend API (Fastify + BullMQ worker).
#
# Контекст сборки — корень репозитория (npm workspaces):
#   docker build -f apps/api/Dockerfile -t quiz-factory-api .
#
# Стадии:
#   deps      — полные зависимости (нужны для сборки TypeScript);
#   build     — компиляция `apps/api` в `dist/`;
#   prod-deps — только production-зависимости;
#   runtime   — минимальный образ с dist, миграциями и entrypoint.

FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build --workspace @quiz-factory/api

FROM node:22-alpine AS prod-deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

RUN addgroup -g 1001 -S nodejs && adduser -S -u 1001 -G nodejs appuser

COPY --from=prod-deps --chown=appuser:nodejs /repo/node_modules ./node_modules
COPY --from=build --chown=appuser:nodejs /repo/packages/shared ./packages/shared
COPY --from=build --chown=appuser:nodejs /repo/apps/api/dist ./dist
# SQL-миграции нужны на старте контейнера: `drizzle-orm/migrator` применяет их
# через `dist/db/migrate.js` (путь резолвится от модуля: /app/dist/db -> /app/drizzle).
COPY --from=build --chown=appuser:nodejs /repo/apps/api/drizzle ./drizzle
COPY --chown=appuser:nodejs apps/api/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

USER appuser
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||4000)+'/health').then(r=>r.json()).then(j=>process.exit(j.status==='ok'?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["./docker-entrypoint.sh"]
