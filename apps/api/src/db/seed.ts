import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { sourceMaterials, topics } from './schema.js';

const dbUrl = process.env.DATABASE_URL ?? 'postgresql://quiz:quiz@localhost:5432/quiz_factory';

// ──────────────────────────────────────────────────────────────────────────
// Seed-данные (ADR §3.1): 3–4 реальные предсобранные темы с метриками и картинками.
// Используются только при пустой таблице topics.
// Метрики и trend_score рассчитаны по формуле ADR §3.1 (k=1):
//   Score = min(100, round((Upvotes*0.6 + Comments*1.5) / max(1, HoursSincePost) * k))
// ──────────────────────────────────────────────────────────────────────────

type SeedTopic = {
  title: string;
  subreddit: string;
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
    title: 'Dune: Part Two dominates the global box office',
    subreddit: 'r/movies',
    upvotes: 42800,
    comments: 3150,
    postUrl: 'https://www.reddit.com/r/movies/comments/dune_part_two',
    hoursAgo: 14,
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d2/Dune_Part_Two_logo.svg/640px-Dune_Part_Two_logo.svg.png',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          '«Дюна: Часть вторая» (Dune: Part Two) — научно-фантастический эпос режиссёра Дени Вильнёва, продолжение фильма 2021 года. Мировая премьера состоялась в 2024 году; картина собрала свыше 700 млн долларов в мировом прокате.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Dune:_Part_Two',
      },
      {
        kind: 'text',
        content:
          'В фильме Тимоти Шаламе возвращается к роли Пола Атрейдеса, а роль Фейд-Рауты Харконнена исполнил Остин Батлер. Съёмки проходили в Иордании и на студии в Будапеште.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Dune:_Part_Two#Cast',
      },
      {
        kind: 'image',
        content: 'Промо-логотип фильма «Дюна: Часть вторая».',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Dune_Part_Two_logo.svg',
        imageUrl:
          'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d2/Dune_Part_Two_logo.svg/640px-Dune_Part_Two_logo.svg.png',
        license: 'Fair use promotional',
      },
    ],
  },
  {
    title: 'Helldivers 2 surges past 8 million sales',
    subreddit: 'r/gaming',
    upvotes: 58600,
    comments: 7800,
    postUrl: 'https://www.reddit.com/r/gaming/comments/helldivers_2_sales',
    hoursAgo: 9,
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/en/thumb/4/45/Helldivers_2_cover_art.jpg/640px-Helldivers_2_cover_art.jpg',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          'Helldivers 2 — кооперативный шутер от третьего лица от студии Arrowhead Game Studios, изданный Sony. За первый месяц после релиза в феврале 2024 года игра разошлась тиражом более 8 миллионов копий, став одним из самых быстрых стартов Sony на PC.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Helldivers_2',
      },
      {
        kind: 'text',
        content:
          'Игроки сражаются за Super Earth против инопланетных угроз — Terminids и Automatons. Игра поддерживает до 4 человек в кооперативе и использует дружественный огонь как ключевую механику.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Helldivers_2#Gameplay',
      },
      {
        kind: 'image',
        content: 'Обложка игры Helldivers 2.',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Helldivers_2_cover_art.jpg',
        imageUrl:
          'https://upload.wikimedia.org/wikipedia/en/thumb/4/45/Helldivers_2_cover_art.jpg/640px-Helldivers_2_cover_art.jpg',
        license: 'Promotional cover art',
      },
    ],
  },
  {
    title: 'Shōgun remake receives universal acclaim on FX',
    subreddit: 'r/television',
    upvotes: 31200,
    comments: 4200,
    postUrl: 'https://www.reddit.com/r/television/comments/shogun_fx',
    hoursAgo: 20,
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/en/thumb/0/0b/Sh%C5%8Dgun_2024_poster.jpg/640px-Sh%C5%8Dgun_2024_poster.jpg',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          '«Сёгун» (Shōgun) — мини-сериал FX 2024 года, адаптация одноимённого романа Джеймса Клавелла 1975 года. Сериал получил 25 номинаций на премию «Эмми» и признан одним из лучших сериалов года.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Sh%C5%8Dgun_(2024_TV_series)',
      },
      {
        kind: 'text',
        content:
          'Действие происходит в Японии 1600 года, накануне битвы при Сэкигахаре. Главные роли исполнили Хироюки Санада (Ёси Торанага) и Космо Джарвис (Джон Блэкторн), английский лоцман, потерпевший кораблекрушение.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Sh%C5%8Dgun_(2024_TV_series)#Cast',
      },
      {
        kind: 'image',
        content: 'Постер мини-сериала «Сёгун» (2024).',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sh%C5%8Dgun_2024_poster.jpg',
        imageUrl:
          'https://upload.wikimedia.org/wikipedia/en/thumb/0/0b/Sh%C5%8Dgun_2024_poster.jpg/640px-Sh%C5%8Dgun_2024_poster.jpg',
        license: 'Promotional poster',
      },
    ],
  },
  {
    title: 'Apple Vision Pro launches with 600+ native apps',
    subreddit: 'r/technology',
    upvotes: 24700,
    comments: 5200,
    postUrl: 'https://www.reddit.com/r/technology/comments/vision_pro_apps',
    hoursAgo: 26,
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Apple_Vision_Pro_%28cropped%29.png/640px-Apple_Vision_Pro_%28cropped%29.png',
    sourceMaterials: [
      {
        kind: 'text',
        content:
          'Apple Vision Pro — гарнитура смешанной реальности от Apple, выпущенная в США в феврале 2024 года. На старте доступно более 600 нативных приложений, включая Disney+, Microsoft Office и Zoom.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Apple_Vision_Pro',
      },
      {
        kind: 'text',
        content:
          'Устройство работает на операционной системе visionOS и управляется с помощью взгляда, жестов рук и голоса. В качестве дисплея используются два микрOLED-экрана с плотностью 23 млн пикселей.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Apple_Vision_Pro#Specifications',
      },
      {
        kind: 'image',
        content: 'Apple Vision Pro — гарнитура смешанной реальности.',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Apple_Vision_Pro.png',
        imageUrl:
          'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Apple_Vision_Pro_%28cropped%29.png/640px-Apple_Vision_Pro_%28cropped%29.png',
        license: 'CC BY-SA 4.0',
      },
    ],
  },
];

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

  console.log(`▶ Заполнение базы ${SEED_TOPICS.length} seed-темами ...`);

  for (const seed of SEED_TOPICS) {
    const [topic] = await db
      .insert(topics)
      .values({
        title: seed.title,
        subreddit: seed.subreddit,
        upvotes: seed.upvotes,
        comments: seed.comments,
        postUrl: seed.postUrl,
        hoursAgo: seed.hoursAgo,
        trendScore: calcTrendScore(seed.upvotes, seed.comments, seed.hoursAgo),
        imageUrl: seed.imageUrl,
      })
      .returning({ id: topics.id });

    if (!topic) {
      throw new Error(`Не удалось создать тему: ${seed.title}`);
    }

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

    console.log(`  ✔ «${seed.title}» + ${seed.sourceMaterials.length} материала(ов)`);
  }

  console.log('✔ Seed завершён.');
  await sql.end({ timeout: 5 });
  process.exit(0);
}

main().catch((err) => {
  console.error('✖ Ошибка seed:', err);
  process.exit(1);
});
