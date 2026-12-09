-- Rename `topics.subreddit` → `topics.source` (Reddit → Habr migration, 2026).
-- Source колонка теперь хранит хаб/категорию Хабра (ru, доступ без OAuth).
ALTER TABLE "topics" RENAME COLUMN "subreddit" TO "source";--> statement-breakpoint
-- Очищаем старые seed-темы (en-US, Reddit-источник) — seed-скрипт наполнит
-- русскоязычными темами с Хабра при следующем запуске.
TRUNCATE TABLE "topics" CASCADE;--> statement-breakpoint
