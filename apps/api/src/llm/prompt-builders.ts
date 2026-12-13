/**
 * Промпт-билдеры для 5 форматов опросников (Этап 4, ADR §3.2 / §3.3).
 *
 * Каждый формат получает:
 *   - системный промпт (роль LLM, формат, правила Data Lineage);
 *   - пользовательский промпт (тема, исходные материалы с id, существующие
 *     is_verified-вопросы как «не дублировать», параметры адаптации, число
 *     вопросов).
 *
 * Data Lineage (ADR §3.3): в промпт передаются блоки `source_materials` с их
 * `id`, и LLM обязан вернуть `sourceMaterialId` + `sourceQuote` на каждый
 * вопрос. Если модель не находит подходящий источник — поле остаётся null,
 * но валидатор (см. `validator.ts`) это помечает как warning, а не ошибку
 * (т.к. модель не всегда может точно процитировать — главное, что связь есть).
 *
 * Защита правок редактора (ADR §3.3): при перегенерации в промпт попадают
 * вопросы с `is_verified=true` как «уже существующие (не дублировать)».
 *
 * Адаптация редактора (ADR §3.4, готовится для Этапа 8): если передан
 * `adaptationProfile`, его параметры инъектируются в системный промпт как
 * активные правила генерации.
 */

import type { QuizFormat } from '../db/schema.js';
import {
  DEFAULT_MAX_QUESTION_LENGTH,
  DEFAULT_QUESTIONS_COUNT,
  type AdaptationProfileSlot,
  type ExistingVerifiedQuestion,
  type SourceMaterialSlot,
} from './schemas.js';

/** Результат билдера промптов — готов к отправке LLM-провайдеру. */
export interface BuiltPrompt {
  system: string;
  user: string;
}

/** Опции запроса генерации (общие для всех форматов). */
export interface PromptBuildOptions {
  format: QuizFormat;
  topicTitle: string;
  sourceMaterials: SourceMaterialSlot[];
  /** Существующие is_verified-вопросы (для перегенерации) — инъекция «не дублировать». */
  existingVerified?: ExistingVerifiedQuestion[];
  /** Активный профиль адаптации (System Profile, ADR §3.4). */
  adaptationProfile?: AdaptationProfileSlot | null;
  /** Сколько вопросов запросить (по умолчанию DEFAULT_QUESTIONS_COUNT). */
  questionsCount?: number;
}

const FORMAT_DESCRIPTIONS: Record<QuizFormat, string> = {
  fact_quiz:
    'классическая викторина на знание фактов по теме. Игровая механика: single_choice (выбор одного правильного варианта из 4).',
  visual_guess:
    'медиа-угадайка: вопрос показывается вместе с изображением из Wikimedia/Habr, игрок угадывает объект/событие/деталь. Игровая механика: media_guess (выбор одного варианта из 4 по картинке). Для каждого вопроса обязательно укажи `mediaUrl` из доступных исходных материалов с изображением.',
  true_false:
    'факт-чек «Правда или Миф»: утверждение, которое нужно проверить. Игровая механика: single_choice (ровно 2 варианта: «Правда» и «Миф»).',
  deep_lore:
    'глубокая викторина по деталям производства/сюжета/контекста — для тех, кто уже разбирается в теме. Игровая механика: single_choice (выбор одного правильного из 4).',
  archetype_test:
    'личностный тест «Кто ты из этой темы?». Игровая механика: personality_match — нет «неправильных» ответов, каждый вариант добавляет вес к одному из 4–6 архетипов. `correctOption` = null, а в `options` используй kind: "weighted" с `weights` (Record<archetypeName, number>).',
};

/**
 * Системный промпт: общая роль + правила Data Lineage + правила механики.
 * Повторяет структуру для всех 5 форматов, отличаясь только описанием формата
 * и обязательностью медиа.
 */
export function buildSystemPrompt(
  format: QuizFormat,
  adaptation: AdaptationProfileSlot | null,
): string {
  const lines: string[] = [
    'Ты — редактор контента «Фабрики опросников». Твоя задача — сгенерировать вопросы для одного опросника по заданной теме, строго опираясь на предоставленные исходные материалы.',
    '',
    `Формат опросника: ${format}. ${FORMAT_DESCRIPTIONS[format]}`,
  ];

  if (format === 'visual_guess') {
    lines.push(
      '',
      'Медиа для visual_guess (обязательно):',
      '- К запросу приложены сами изображения из материалов `kind=image`; порядок совпадает с порядком материалов в пользовательском промпте.',
      '- Каждый вопрос строй по конкретному изображению: правильный ответ должен быть виден или однозначно выводим из того, что на картинке.',
      '- `mediaUrl` — URL выбранного изображения; `sourceMaterialId` — id этого же image-материала.',
      '- `sourceQuote` — краткое описание видимого фрагмента, на котором основан ответ (что именно на картинке подтверждает правильный вариант).',
      '- Не задавай вопрос, на который нельзя ответить по изображению.',
      '- Старайся не повторять один и тот же `mediaUrl`, если изображений несколько; при нехватке изображений два вопроса могут опираться на одну картинку, но оба должны быть ответимы по ней.',
    );
  }

  lines.push(
    '',
    'Data Lineage (обязательно):',
    '- Каждый вопрос должен опираться на конкретный блок исходных материалов.',
    '- В ответе укажи `sourceMaterialId` — UUID блока, на который опираешься, и `sourceQuote` — дословную цитату-основание из этого блока.',
    '- Не выдумывай факты, которых нет в исходных материалах. Если информации недостаточно для качественного вопроса — лучше пропустить, чем галлюцинировать.',
    '',
    'Существующие вопросы (с пометкой «уже есть») — не дублируй их по смыслу.',
    '',
    'Структура ответа (JSON, строго по схеме):',
    '- `format` — код формата (один из 5).',
    '- `questions[]`: `text`, `options[]` (plain или weighted), `correctOption` (индекс для single/media, null для personality), `difficulty` (easy/medium/hard), `explanation`, `mediaUrl` (null если не media_guess), `sourceMaterialId`, `sourceQuote`.',
    '- Для `true_false`: ровно 2 варианта — «Правда» и «Миф».',
    '- Для `archetype_test`: используй kind: "weighted" с `weights` по архетипам; `correctOption` = null.',
  );

  if (adaptation) {
    lines.push(
      '',
      'Параметры адаптации редакции (обязательно учти при генерации):',
      `- preferred_difficulty: ${adaptation.preferredDifficulty} (стремись, чтобы большинство вопросов было этой сложности).`,
      `- max_question_length: ${adaptation.maxQuestionLength} символов (текст вопроса не длиннее).`,
      `- tone_style: ${adaptation.toneStyle}.`,
    );
    if (adaptation.customInstruction) {
      lines.push(`- custom_instruction: ${adaptation.customInstruction}`);
    }
  } else {
    lines.push(
      '',
      `Параметры по умолчанию: средняя сложность, текст вопроса до ${DEFAULT_MAX_QUESTION_LENGTH} символов, нейтральный тон.`,
    );
  }

  return lines.join('\n');
}

/**
 * Пользовательский промпт: тема + блоки исходных материалов с id + существующие
 * is_verified-вопросы + запрашиваемое число вопросов.
 */
export function buildUserPrompt(opts: PromptBuildOptions): string {
  const count = opts.questionsCount ?? DEFAULT_QUESTIONS_COUNT;
  const lines: string[] = [
    `Тема: «${opts.topicTitle}»`,
    '',
    `Сгенерируй ${count} вопросов для формата «${opts.format}».`,
    '',
    'Исходные материалы (используй только их; в `sourceMaterialId` подставляй id блока):',
  ];

  if (opts.sourceMaterials.length === 0) {
    lines.push('— (исходные материалы отсутствуют; в этом случае откажись от генерации и верни пустой массив questions).');
  } else {
    for (const m of opts.sourceMaterials) {
      const meta = `kind=${m.kind}${m.imageUrl ? `, image=${m.imageUrl}` : ''}${m.license ? `, license=${m.license}` : ''}`;
      lines.push(`[${m.id}] (${meta}) ${m.sourceUrl}`);
      lines.push(`  ${m.content}`);
    }
  }

  if (opts.existingVerified && opts.existingVerified.length > 0) {
    lines.push('', 'Уже существующие проверенные вопросы (НЕ дублируй по смыслу):');
    for (const q of opts.existingVerified) {
      const preview =
        typeof q.text === 'string' && q.text.length > 120 ? `${q.text.slice(0, 120)}…` : q.text;
      lines.push(`— ${preview}`);
    }
  }

  return lines.join('\n');
}

/** Собирает system + user промпты по формату. */
export function buildPrompt(opts: PromptBuildOptions): BuiltPrompt {
  return {
    system: buildSystemPrompt(opts.format, opts.adaptationProfile ?? null),
    user: buildUserPrompt(opts),
  };
}
