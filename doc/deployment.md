# Продакшен-деплой на VPS (Docker Compose)

Инструкция для развёртывания «Фабрики опросников» на VPS. Локальная разработка
описана в основном [`README.md`](../README.md) — здесь только продакшен.

Состав стека (`docker-compose.yml`, 4 сервиса):

| Сервис     | Образ / сборка        | Роль                                                                  |
| ---------- | --------------------- | --------------------------------------------------------------------- |
| `postgres` | `postgres:16-alpine`  | БД (volume `quiz_factory_prod_pgdata`), наружу не публикуется         |
| `redis`    | `redis:7-alpine`      | Очередь BullMQ (volume `quiz_factory_prod_redisdata`)                 |
| `api`      | `apps/api/Dockerfile` | Fastify API + BullMQ worker, при старте применяет миграции Drizzle    |
| `web`      | `apps/web/Dockerfile` | Nginx: статика Vite + прокси `/api` → `api:4000`, публикуется на host |

Сети: `frontend` (`web` ↔ `api`), `backend` (`api` ↔ `postgres`/`redis`).
БД и Redis доступны только внутри docker-сети.

---

## 1. Требования к серверу

- VPS с Linux (проверено на Ubuntu 22.04/24.04), 2 vCPU / 2–4 GB RAM / 20 GB SSD.
- Docker Engine 24+ с плагином Compose v2 (`docker compose version`).
- Открытые порты: `80`/`443` (при использовании reverse proxy) и `WEB_PORT` (по умолчанию `8080`).
- Исходящий HTTPS к LLM-провайдеру (OpenRouter / RouterAI) и к источникам discovery (habr.com, wikipedia.org, commons.wikimedia.org).

Установка Docker (Ubuntu):

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"   # перелогиниться после этого
```

---

## 2. Подготовка проекта

```bash
git clone <repo-url> quiz-factory
cd quiz-factory
cp .env.production.example .env.production
```

Заполнить `.env.production`:

- `POSTGRES_PASSWORD` — обязателен; используйте URL-безопасные символы
  (без `: @ / ? #`), пароль подставляется в `DATABASE_URL`;
- `LLM_PROVIDER` (`openrouter` | `routerai`) и ключ выбранного провайдера
  (`OPENROUTER_API_KEY` или `ROUTERAI_API_KEY`);
- `WEB_PORT` — внешний порт web-контейнера (по умолчанию `8080`);
- `SEED_ON_START=true` — наполнение БД при старте (по умолчанию `false`):
  seed идемпотентен и пропускается, если таблица `topics` не пуста. Primary —
  live-fetch тем с Хабра, fallback — предсобранные темы, поэтому после установки
  на проде сразу есть данные. Поставьте `false`, если seed не нужен.

Файл `.env.production` содержит секреты и в git не попадает (`.gitignore`).
Права: `chmod 600 .env.production`.

---

## 3. Запуск

```bash
docker compose --env-file .env.production -f docker-compose.yml up -d --build
```

Тот же сценарий доступен через npm-скрипты (полезно при локальной проверке на
Docker Desktop):

```bash
npm run prod:up     # сборка + запуск
npm run prod:ps     # статус контейнеров
npm run prod:logs   # логи всех сервисов
npm run prod:down   # остановка
```

Что происходит при старте `api`: контейнер применяет миграции из `apps/api/drizzle`
(`apps/api/docker-entrypoint.sh`), затем (при `SEED_ON_START=true`) наполняет БД
seed-данными, после чего запускает `node dist/server.js` (Fastify + BullMQ worker
в одном процессе).

Альтернатива seed при старте — обновить темы уже на запущенном приложении:

```bash
curl -fsS -X POST http://localhost:8080/api/topics/refresh   # live-fetch тем (Хабр) + материалы
```

Дальше генерация 5 опросников по теме запускается из Студии
(`/studio/topics` → тема → «Создать 5 опросников») или
`POST /api/topics/:id/quizzes`.

Проверка:

```bash
docker compose --env-file .env.production -f docker-compose.yml ps
curl -fsS http://localhost:8080/api/health   # {"status":"ok", ...}
curl -fsS -o /dev/null -w '%{http_code}\n' http://localhost:8080/studio/topics   # 200
```

Последний запрос проверяет SPA-fallback Nginx. `/api/*` проксируется на
`api:4000` со срезанием префикса `/api`.

---

## 4. Reverse proxy и TLS (рекомендуется)

Web-контейнер слушает `8080`; для домена поставьте перед ним Caddy/Nginx с TLS.
Пример Caddy (`/etc/caddy/Caddyfile`):

```caddyfile
quiz.example.com {
  reverse_proxy 127.0.0.1:8080
}
```

Caddy сам выпустит сертификат Let's Encrypt. Для чистого Nginx — обычный
`proxy_pass http://127.0.0.1:8080;` с `proxy_set_header Host $host;`.

После настройки reverse proxy закройте прямой доступ к `8080` в файрволе:

```bash
sudo ufw allow 22,80,443/tcp
sudo ufw enable
```

В `.env.production` можно поставить `WEB_PORT=127.0.0.1:8080` (compose
поддерживает привязку к loopback) — тогда порт не будет виден снаружи.

### 4.1. TLS-инспектирующий прокси / антивирус

Если окружение подменяет TLS-сертификаты (корпоративный VPN, антивирус с MITM),
контейнер `api` не сможет обратиться к LLM-провайдеру: в логах генерации будет
`LLM call failed ... fetch failed`, а причина — `SELF_SIGNED_CERT_IN_CHAIN`.

Решение — положить корневой сертификат прокси в `certs/extra-ca.pem` и поднять
стек с опциональным override:

```bash
mkdir -p certs
# certs/extra-ca.pem — корневой (self-signed) сертификат прокси в PEM
docker compose --env-file .env.production \
  -f docker-compose.yml -f docker-compose.ca.yml up -d
```

`certs/` в git не попадает. На обычном VPS без TLS-инспекции override не нужен.

---

## 5. Обновление версии

```bash
git pull
docker compose --env-file .env.production -f docker-compose.yml up -d --build
```

Миграции применяются автоматически при старте нового контейнера `api`.
Старые образы удаляются командой `docker image prune -f`.

---

## 6. Обслуживание и диагностика

```bash
# Логи одного сервиса
docker compose --env-file .env.production -f docker-compose.yml logs -f api

# Shell внутри контейнера
docker compose --env-file .env.production -f docker-compose.yml exec api sh

# Ручной seed (если SEED_ON_START не использовался)
docker compose --env-file .env.production -f docker-compose.yml exec api \
  node dist/db/seed.js

# Бэкап БД
docker compose --env-file .env.production -f docker-compose.yml exec -T postgres \
  pg_dump -U quiz quiz_factory | gzip > "backup-$(date +%F).sql.gz"

# Восстановление
gunzip -c backup-2026-01-01.sql.gz | \
  docker compose --env-file .env.production -f docker-compose.yml exec -T postgres \
  psql -U quiz -d quiz_factory
```

Типовые проблемы:

- `POSTGRES_PASSWORD` не задан → compose падает с сообщением из `docker-compose.yml`.
- `api` в статусе `unhealthy` → проверьте `docker compose ... logs api`;
  `/health` отдаёт `degraded`, если нет доступа к `postgres` или `redis`.
- Ошибки LLM (`401`/`429`) видны в `error_message` опросников в Студии; ключ и
  лимиты проверяются в кабинете провайдера.
- `web` не стартует с `host not found in upstream "api"` → сервис `api` не поднялся;
  `web` зависит от `api` в состоянии `healthy`, дождитесь пересборки/старта.
- Docker Desktop на Windows за VPN/антивирусом: DNS внутри контейнера может
  отдавать `EAI_AGAIN` (внешние домены не резолвятся, локальные сервисы работают).
  Проверка: `docker compose ... exec api node -e "require('dns').promises.lookup('google.com').then(console.log)"`.
  Лечится перезапуском Docker Desktop или явным DNS в локальном override-файле:
  `services: { api: { dns: [8.8.8.8, 1.1.1.1] } }` (наружу не коммитить, на VPS не нужно).

---

## 7. Отличие от локальной разработки

Локально (см. `README.md`) поднимаются только `postgres` и `redis`
(`docker-compose.dev.yml`), а API и web запускаются нативно (`npm run dev`) —
быстрый HMR. В продакшене API и web собираются в образы и работают в контейнерах.
Перед локальной проверкой `docker-compose.yml` остановите dev-инфраструктуру
(`npm run infra:down`), чтобы не конфликтовать за порты.
