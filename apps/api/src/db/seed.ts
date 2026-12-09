import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { sourceMaterials, topics } from './schema.js';
import { createHabrClient } from '../modules/topics/discovery/habr-client.js';
import { globalFetch } from '../modules/topics/discovery/http-transport.js';
import { hoursSince } from '../modules/topics/discovery/trend-score.js';

const dbUrl = process.env['DATABASE_URL'] ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory';

// ──────────────────────────────────────────────────────────────────────────
// Seed-данные (ADR §3.1): fallback-темы, если live-fetch с Хабра недоступен.
// Источник — Хабр (русскоязычный, доступен в РФ без OAuth), реальные публикации
// декабря 2026. Метрики и trend_score рассчитаны по формуле ADR §3.1 (k=1):
//   Score = min(100, round((Upvotes*0.6 + Comments*1.5) / max(1, HoursSincePost) * k))
//
// Primary: `main()` пытается наполнить БД живыми темами с Хабра (RSS top/daily
// + kek/v2 метрики). Эти статичные SEED_TOPICS — fallback на случай сетевого
// сбоя, чтобы БД не осталась пустой (ADR §3.1: seed при пустой таблице).
// ──────────────────────────────────────────────────────────────────────────

type SeedTopic = {
  title: string;
  source: string;
  upvotes: number;
  comments: number;
  postUrl: string;
  hoursAgo: number;
  imageUrl: string;
  sourceMaterials: Array<{
    kind: 'text' | 'image';
    content: string;
    sourceUrl: string;
    imageUrl?: string;
    license?: string;
  }>;
};

function calcTrendScore(upvotes: number, comments: number, hoursAgo: number, k = 1): number {
  const raw = ((upvotes * 0.6 + comments * 1.5) / Math.max(1, hoursAgo)) * k;
  return Math.min(100, Math.round(raw));
}

const SEED_TOPICS: SeedTopic[] = [
  {
    title: '«Орды орков у ворот»: SQLite 3.54.1 — последний релиз, написанный человеком',
    source: 'SQLite',
    upvotes: 40,
    comments: 86,
    postUrl: 'https://habr.com/ru/articles/1117338/',
    hoursAgo: 22,
    imageUrl: 'https://habrastorage.org/extt/19/d5/5f/19d55f60599f14cfe7a3e5e1663c9862.png',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          'Создатель SQLite Ричард Хипп сообщил, что версия 3.54.1 является последним релизом SQLite, созданным человеком от начала и до конца. Разработчиков проекта завалили сгенерированными баг-репортами: теперь их приходит до 40 в сутки, а ранее было около 3–4. Чтобы разгрести нагрузку, команда подключила ИИ-агентов.',
        sourceUrl: 'https://habr.com/ru/articles/1117338/',
      },
      {
        kind: 'text',
        content:
          'Хипп начал использовать «машину» для патчей: ИИ-агенты предлагают патч и набор тестов, человек спорит и уточняет. Типичный патч — одна-две строки кода и 30–40 строк новых тестов. Код, созданный ИИ-агентами, команда также считает общественным достоянием.',
        sourceUrl: 'https://habr.com/ru/articles/1117338/#habracut',
      },
      {
        kind: 'image',
        content: 'Иллюстрация к статье «SQLite 3.54.1 — последний человеческий релив».',
        sourceUrl: 'https://habr.com/ru/articles/1117338/',
        imageUrl: 'https://habrastorage.org/extt/19/d5/5f/19d55f60599f14cfe7a3e5e1663c9862.png',
        license: 'Habr editorial',
      },
    ],
  },
  {
    title: 'Приватное облако без кофеина: как мы его «заварили» за 8 часов',
    source: 'DevOps',
    upvotes: 58,
    comments: 42,
    postUrl: 'https://habr.com/ru/companies/jetinfosystems/articles/1117242/',
    hoursAgo: 23,
    imageUrl: 'https://habrastorage.org/extt/dd/ee/38/ddee388aa35adf6c940223f67940df9f.jpg',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          'Евгений Григорьев, архитектор центра сетевых решений «Инфосистемы Джет», рассказывает об унификации развёртывания сервисов: деплой приватного облака упакован в переиспользуемый бандл — «капсулу», которую инженер готовит один раз, и она даёт один и тот же результат на голом железе, в виртуализации или в контейнерах.',
        sourceUrl: 'https://habr.com/ru/companies/jetinfosystems/articles/1117242/',
      },
      {
        kind: 'text',
        content:
          'Первая капсула развернула приватное облако для телеком-оператора за 8 часов вместо 3–4 месяцев ручной работы. Подход унифицирует рутинные операции развёртывания и переносит их из ручного режима в воспроизводимый «кофейный» сценарий.',
        sourceUrl: 'https://habr.com/ru/companies/jetinfosystems/articles/1117242/#habracut',
      },
      {
        kind: 'image',
        content: 'Иллюстрация к статье о приватном облаке «без кофеина».',
        sourceUrl: 'https://habr.com/ru/companies/jetinfosystems/articles/1117242/',
        imageUrl: 'https://habrastorage.org/extt/dd/ee/38/ddee388aa35adf6c940223f67940df9f.jpg',
        license: 'Инфосистемы Джет',
      },
    ],
  },
  {
    title: 'ИИ из будущего сам себя придумал? Гиперверие и безумные философы 90-х',
    source: 'Искусственный интеллект',
    upvotes: 33,
    comments: 51,
    postUrl: 'https://habr.com/ru/companies/ispsystem/articles/1117720/',
    hoursAgo: 4,
    imageUrl: 'https://habrastorage.org/extt/9e/eb/0d/9eeb0df605ad9f2676619e317f17545a.png',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          'AGI в природе до сих пор нет, вопреки пресс-релизам бигтеха. Но идея цифрового сверхразума уже заставляет корпорации скупать вагоны чипов, строить гигантские дата-центры и расконсервировать под них атомные электростанции. Получается петля времени: сверхразум из будущего ещё не родился, но уже «использует» людей из прошлого как строителей самого себя.',
        sourceUrl: 'https://habr.com/ru/companies/ispsystem/articles/1117720/',
      },
      {
        kind: 'text',
        content:
          'В современной культуре для таких фокусов есть слово — гиперверие. Разбираемся, причём тут странная тусовка британских рейв-философов 90-х (Ccru, Ник Ланд) и какое отношение это имеет к хайпу вокруг ИИ.',
        sourceUrl: 'https://habr.com/ru/companies/ispsystem/articles/1117720/#habracut',
      },
      {
        kind: 'image',
        content: 'Иллюстрация к статье о гиперверии и философии ИИ.',
        sourceUrl: 'https://habr.com/ru/companies/ispsystem/articles/1117720/',
        imageUrl: 'https://habrastorage.org/extt/9e/eb/0d/9eeb0df605ad9f2676619e317f17545a.png',
        license: 'ISPsystem',
      },
    ],
  },
  {
    title: 'Hetzner открыт, но молчит на SNI google.com: замер из России',
    source: 'Сети',
    upvotes: 47,
    comments: 120,
    postUrl: 'https://habr.com/ru/articles/1117596/',
    hoursAgo: 16,
    imageUrl: 'https://habrastorage.org/extt/12/58/88/125888fe50a43028ba00ef8f009f7b7b.png',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          'Ночью 6 декабря автор прогнал по TCP 6,3 млн адресов 158 хостеров с российских точек. По IP закрыто 1,6 %; у Hetzner, OVH и DigitalOcean — около процента. Затем на открытые адреса отправлен ClientHello с разными именами в SNI: с example.com сервер отвечает, а с google.com, microsoft.com и github.com TCP открывается, дальше тишина. Молчат 38 вариантов из 65.',
        sourceUrl: 'https://habr.com/ru/articles/1117596/',
      },
      {
        kind: 'text',
        content:
          'Замер показывает, что блокировка работает не только по IP, но и на уровне SNI (Server Name Indication) — часть хостингов открывает TCP, но замолкает при совпадении SNI с популярными доменами. Это диагностика доступности зарубежных хостингов из РФ.',
        sourceUrl: 'https://habr.com/ru/articles/1117596/#habracut',
      },
      {
        kind: 'image',
        content: 'Иллюстрация к замеру доступности Hetzner из России.',
        sourceUrl: 'https://habr.com/ru/articles/1117596/',
        imageUrl: 'https://habrastorage.org/extt/12/58/88/125888fe50a43028ba00ef8f009f7b7b.png',
        license: 'Habr user content',
      },
    ],
  },
];

const UA =
  process.env['DISCOVERY_USER_AGENT'] ?? 'quiz-factory-bot/0.1 (discovery; +https://example.org)';

/**
 * Живой fetch тем с Хабра (RSS top/daily + kek/v2 метрики) → формат SeedTopic.
 * При сетевом сбое возвращает пустой массив; main() тогда использует SEED_TOPICS.
 */
async function fetchLiveTopics(limit: number): Promise<SeedTopic[]> {
  const habr = createHabrClient(globalFetch, UA);
  const posts = await habr.fetchTopPosts({ limit, window: 'daily' });
  return posts.map((p) => {
    const hoursAgo = p.createdUtc > 0 ? hoursSince(p.createdUtc) : 0;
    return {
      title: p.title,
      source: p.source,
      upvotes: p.upvotes,
      comments: p.comments,
      postUrl: p.postUrl,
      hoursAgo,
      imageUrl: p.thumbnailUrl ?? '',
      // Live-fetch не тянет source_materials (Wikipedia/Commons — отдельный ход;
      // enrichment идёт через discovery-сервис при POST /topics/refresh).
      // Seed кладёт только тему; материалы добавит живой discovery-проход.
      sourceMaterials: [],
    } satisfies SeedTopic;
  });
}

async function main() {
  const sql = postgres(dbUrl, { prepare: false, max: 1 });
  const db = drizzle(sql, { schema: { topics, sourceMaterials } });

  // Проверяем, есть ли уже темы. Если есть — пропускаем seed (идемпотентность).
  const existing = await db.select({ id: topics.id }).from(topics).limit(1);
  if (existing.length > 0) {
    console.log('ℹ Таблица topics уже содержит данные — seed пропущен.');
    await sql.end({ timeout: 5 });
    process.exit(0);
  }

  // Primary: живые темы с Хабра. Fallback: статичные SEED_TOPICS.
  let seedTopics: SeedTopic[];
  try {
    console.log('▶ Попытка live-fetch тем с Хабра (RSS top/daily + kek/v2) ...');
    seedTopics = await fetchLiveTopics(5);
    if (seedTopics.length === 0) throw new Error('Habr вернул 0 публикаций');
    console.log(`  ✔ Habr: ${seedTopics.length} живых тем.`);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.log(`  ✖ Live-fetch не удался (${reason}), fallback на статичные SEED_TOPICS.`);
    seedTopics = SEED_TOPICS;
  }

  console.log(`▶ Заполнение базы ${seedTopics.length} темами ...`);

  for (const seed of seedTopics) {
    const [topic] = await db
      .insert(topics)
      .values({
        title: seed.title,
        source: seed.source,
        upvotes: seed.upvotes,
        comments: seed.comments,
        postUrl: seed.postUrl,
        hoursAgo: seed.hoursAgo,
        trendScore: calcTrendScore(seed.upvotes, seed.comments, seed.hoursAgo),
        imageUrl: seed.imageUrl || null,
      })
      .returning({ id: topics.id });

    if (!topic) {
      throw new Error(`Не удалось создать тему: ${seed.title}`);
    }

    if (seed.sourceMaterials.length > 0) {
      await db.insert(sourceMaterials).values(
        seed.sourceMaterials.map((m) => ({
          topicId: topic.id,
          kind: m.kind,
          content: m.content,
          sourceUrl: m.sourceUrl,
          imageUrl: m.imageUrl,
          license: m.license,
        })),
      );
    }

    console.log(`  ✔ «${seed.title}» (source: ${seed.source}) + ${seed.sourceMaterials.length} материала(ов)`);
  }

  console.log('✔ Seed завершён.');
  await sql.end({ timeout: 5 });
  process.exit(0);
}

main().catch((err) => {
  console.error('✖ Ошибка seed:', err);
  process.exit(1);
});
