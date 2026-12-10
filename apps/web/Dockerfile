# syntax=docker/dockerfile:1

# Продакшен-образ frontend: Vite-сборка -> Nginx (статика + проксирование /api).
#
# Контекст сборки — корень репозитория (npm workspaces):
#   docker build -f apps/web/Dockerfile -t quiz-factory-web .

FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web

# Базовый URL API на этапе сборки Vite (`import.meta.env.VITE_API_BASE_URL`).
# В прод-контейнере `/api` проксируется Nginx на сервис `api`.
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm run build --workspace @quiz-factory/web

FROM nginx:1.27-alpine AS runtime

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
