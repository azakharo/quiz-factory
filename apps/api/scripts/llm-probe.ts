/**
 * Боевая проверка LLM-уровня (Этап 4): реальный вызов активного провайдера
 * (`LLM_PROVIDER` = openrouter | routerai).
 *
 * Запуск из корня репозитория (чтобы подхватился корневой .env):
 *   npx tsx apps/api/scripts/llm-probe.ts [format]
 *
 * Печатает сырой content от провайдера и результат валидатора.
 */

import { getLlmProviderConfig } from '../src/config/env.js';
import { buildPrompt, createLlmClient, type QuizFormat } from '../src/llm/index.js';
import type { SourceMaterialSlot } from '../src/llm/schemas.js';
import { quizFormatEnum } from '../src/db/schema.js';

const ALLOWED_FORMATS: readonly QuizFormat[] = quizFormatEnum.enumValues;

const formatArg = (process.argv[2] ?? 'fact_quiz') as QuizFormat;
if (!ALLOWED_FORMATS.includes(formatArg)) {
  console.error(`Unknown format "${formatArg}". Allowed: ${ALLOWED_FORMATS.join(', ')}`);
  process.exit(1);
}

const sourceMaterials: SourceMaterialSlot[] = [
  {
    id: '6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b',
    kind: 'text',
    content:
      'SQLite 3.54.1 — очередной релиз, созданный целиком на основе изменений сообщества. В этом выпуске исправлено более 40 багов, реализована поддержка новых типов данных и улучшена производительность запросов с индексами.',
    sourceUrl: 'https://habr.com/ru/articles/1117338/',
    imageUrl: null,
    license: null,
  },
  {
    id: '7a2d3b9f-4c5e-4f60-9b0c-1d2e3f4a5b6c',
    kind: 'text',
    content:
      'Разработчики отмечают, что новый планировщик запросов в SQLite 3.54.1 выбирает индексы на 30% быстрее на типичных OLTP-нагрузках. Тесты проводились на датасетах TPC-C и синтетических таблицах до 10 млн строк.',
    sourceUrl: 'https://habr.com/ru/articles/1117338/',
    imageUrl: null,
    license: null,
  },
  {
    id: '8b3e4c0a-5d6f-4071-8c1d-2e3f4a5b6c7d',
    kind: 'image',
    content: 'Скриншот графика сравнения времени выполнения запросов в SQLite 3.54.1 и 3.54.0.',
    sourceUrl: 'https://habr.com/ru/articles/1117338/',
    imageUrl: 'https://habrastorage.org/extt/19/d5/5f/19d55f60599f14cfe7a3e5e1663c9862.png',
    license: 'Habr',
  },
];

const prompt = buildPrompt({
  format: formatArg,
  topicTitle: 'SQLite 3.54.1 — очередной релиз',
  sourceMaterials,
  questionsCount: 3,
});

const client = createLlmClient();
const providerConfig = getLlmProviderConfig();

console.log('=== provider:', providerConfig.provider);
console.log('=== model:', providerConfig.model);
console.log('=== format:', formatArg);
console.log('=== system prompt:\n' + prompt.system);
console.log('=== user prompt:\n' + prompt.user);
console.log(`=== calling ${providerConfig.displayName}...`);

try {
  const result = await client.generate({
    format: formatArg,
    system: prompt.system,
    user: prompt.user,
  });
  console.log('=== validated response:\n' + JSON.stringify(result.response, null, 2));
  console.log('=== warnings:', result.warnings.length ? result.warnings : '(none)');
} catch (err) {
  console.error('=== FAILED:', err instanceof Error ? err.message : err);
  if (err instanceof Error && err.cause) console.error('cause:', err.cause);
  process.exit(2);
}
