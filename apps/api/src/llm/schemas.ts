/**
 * JSON Schema и типы ответов LLM для 5 форматов опросников (Этап 4, ADR §3.2).
 *
 * Единый контракт `LlmQuizResponse`: LLM возвращает массив вопросов, каждый
 * со ссылкой на `sourceMaterialId` и `sourceQuote` (Data Lineage, ADR §3.3).
 *
 * Формат `personality_match` (архетипы) не имеет «правильного» ответа —
 * `correctOption` отсутствует, вместо него в `options` лежат объекты с весами
 * архетипов. Чтобы сохранить единый JSON Schema для всех 5 форматов и
 * одновременно поддержать `additionalProperties: false` (требование strict
 * mode), `options` сделаны `oneOf` по дискриминатору `kind`:
 *   - `plain`   — строка варианта (single_choice / media_guess / true_false);
 *   - `weighted` — { text, weights: Record<archetype, number> } (personality).
 *
 * Схема передаётся провайдеру как `response_format.json_schema.schema`
 * (strict: true). Поэтому все свойства перечислены в `required`,
 * `additionalProperties: false` и нет optional-полей внутри объектов.
 */

import {
  difficultyEnum,
  quizFormatEnum,
  type Difficulty,
  type QuizFormat,
  type QuizMechanic,
  type SourceMaterialKind,
} from '../db/schema.js';

/** JSON Schema, передаваемый провайдеру как `response_format.json_schema.schema`. */
export const quizResponseSchema = {
  type: 'object',
  properties: {
    format: {
      type: 'string',
      enum: [...quizFormatEnum.enumValues],
      description: 'Формат опросника, для которого сгенерированы вопросы.',
    },
    questions: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description: 'Текст вопроса, до maxQuestionLength символов (из адаптации).',
          },
          options: {
            type: 'array',
            minItems: 2,
            items: {
              oneOf: [
                {
                  type: 'object',
                  properties: {
                    kind: { type: 'string', enum: ['plain'] },
                    text: {
                      type: 'string',
                      description: 'Текст варианта ответа.',
                    },
                  },
                  required: ['kind', 'text'],
                  additionalProperties: false,
                },
                {
                  type: 'object',
                  properties: {
                    kind: { type: 'string', enum: ['weighted'] },
                    text: {
                      type: 'string',
                      description: 'Текст варианта ответа.',
                    },
                    weights: {
                      type: 'object',
                      description:
                        'Весовой вклад варианта в архетипы (для personality_match). Ключи — имена архетипов, значения — числа.',
                      additionalProperties: { type: 'number' },
                    },
                  },
                  required: ['kind', 'text', 'weights'],
                  additionalProperties: false,
                },
              ],
            },
          },
          correctOption: {
            type: ['integer', 'null'],
            description:
              'Индекс правильного ответа в `options` (для single_choice/media_guess). Для personality_match — null.',
          },
          difficulty: {
            type: 'string',
            enum: [...difficultyEnum.enumValues],
            description: 'Сложность вопроса для runtime-адаптации (ADR §3.4).',
          },
          explanation: {
            type: 'string',
            description:
              'Краткое объяснение правильного ответа для мгновенной обратной связи в плеере.',
          },
          mediaUrl: {
            type: ['string', 'null'],
            description: 'URL изображения для media_guess или null, если медиа не требуется.',
          },
          sourceMaterialId: {
            type: ['string', 'null'],
            format: 'uuid',
            description:
              'UUID исходного материала, на котором основан вопрос. null недопустим (Data Lineage), но схема допускает для устойчивости к галлюцинациям.',
          },
          sourceQuote: {
            type: ['string', 'null'],
            description:
              'Дословная цитата из sourceMaterialId, обосновывающая ответ. null недопустим, но допускается для устойчивости.',
          },
        },
        required: [
          'text',
          'options',
          'correctOption',
          'difficulty',
          'explanation',
          'mediaUrl',
          'sourceMaterialId',
          'sourceQuote',
        ],
        additionalProperties: false,
      },
    },
  },
  required: ['format', 'questions'],
  additionalProperties: false,
} as const;

/** Имя схемы для `response_format.json_schema.name`. */
export const QUIZ_RESPONSE_SCHEMA_NAME = 'quiz_questions';

/** Минимальное число вопросов, которое валидатор считает «достаточным» для одного формата. */
export const MIN_QUESTIONS_PER_FORMAT = 3;

/** Максимальная длина текста вопроса по умолчанию (ADR §3.4, base default профиля). */
export const DEFAULT_MAX_QUESTION_LENGTH = 200;

// ──────────────────────────────────────────────────────────────────────────
// TS-типы (runtime-валидация выполняется в `validator.ts`)
// ──────────────────────────────────────────────────────────────────────────

/** Вариант ответа, размеченный дискриминатором `kind` (как в JSON Schema). */
export type LlmOption =
  | { kind: 'plain'; text: string }
  | { kind: 'weighted'; text: string; weights: Record<string, number> };

/** Один вопрос в ответе LLM (до нормализации в строку БД). */
export interface LlmQuestion {
  text: string;
  options: LlmOption[];
  correctOption: number | null;
  difficulty: Difficulty;
  explanation: string;
  mediaUrl: string | null;
  sourceMaterialId: string | null;
  sourceQuote: string | null;
}

/** Полный ответ LLM по одному формату. */
export interface LlmQuizResponse {
  format: QuizFormat;
  questions: LlmQuestion[];
}

/** Маппинг формата → механика (ADR §3.2, повторяет правило создания опросников). */
export const FORMAT_TO_MECHANIC: Record<QuizFormat, QuizMechanic> = {
  fact_quiz: 'single_choice',
  visual_guess: 'media_guess',
  true_false: 'single_choice',
  deep_lore: 'single_choice',
  archetype_test: 'personality_match',
};

/** Число вопросов, которое запрашиваем у LLM по умолчанию (один опросник). */
export const DEFAULT_QUESTIONS_COUNT = 5;

/** Описание «слота» исходного материала для промпта (передаётся LLM с id). */
export interface SourceMaterialSlot {
  id: string;
  kind: SourceMaterialKind;
  content: string;
  sourceUrl: string;
  imageUrl: string | null;
  license: string | null;
}

/** Существующий вопрос с is_verified=true (инъекция «не дублировать» при перегенерации). */
export interface ExistingVerifiedQuestion {
  text: string;
  options: unknown;
  correctOption: number | null;
  archetypeWeights: unknown;
  difficulty: Difficulty;
}

/** Параметры адаптации редактора (System Profile, ADR §3.4) — инъекция в системный промпт. */
export interface AdaptationProfileSlot {
  preferredDifficulty: Difficulty;
  maxQuestionLength: number;
  toneStyle: string;
  customInstruction: string | null;
}
