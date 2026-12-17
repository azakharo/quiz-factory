/**
 * Валидация ответа LLM по JSON Schema (Этап 4).
 *
 * LLM-провайдер с `response_format.type=json_schema` (strict: true) уже
 * гарантирует соответствие схеме на стороне провайдера, но:
 *   1. Не все провайдеры одинаково строги (ADR-риск: «Неструктурированный
 *      ответ LLM») — поэтому дублируем валидацию на стороне сервера.
 *   2. Нужно проверить семантические правила, которые JSON Schema не
 *      выражает: число вопросов, непустые опции, совпадение формата,
 *      presence `sourceMaterialId`/`sourceQuote` (warning, не fatal),
 *      соответствие типа опций механике.
 *
 * Валидация намеренно ручная (без ajv/io-ts) — схема одна, проверки
 * локальные, лишняя зависимость не оправдана.
 */

import { difficultyEnum, type Difficulty, type QuizFormat } from '../db/schema.js';
import {
  MIN_QUESTIONS_PER_FORMAT,
  type LlmOption,
  type LlmQuestion,
  type LlmQuizResponse,
} from './schemas.js';

function isDifficulty(value: string | null | undefined): value is Difficulty {
  return value != null && difficultyEnum.enumValues.some((difficulty) => difficulty === value);
}

/** Результат валидации: либо готовый к употреблению ответ, либо список ошибок. */
export interface ValidationResult {
  ok: boolean;
  /** Нормализованный ответ (если ok=true). */
  response?: LlmQuizResponse;
  /** Фатальные ошибки (почему ответ нельзя сохранить). */
  errors: string[];
  /** Предупреждения (ответ принят, но что-то настораживает). */
  warnings: string[];
}

/** Опции валидации: переопределение минимального числа вопросов. */
export interface ValidationOptions {
  /**
   * Минимально допустимое число вопросов. Перегенерация после правок редактора
   * просит у LLM меньше вопросов, чем `MIN_QUESTIONS_PER_FORMAT`
   * (например, 1 при 4 подтверждённых), поэтому порог задаётся вызывающим.
   */
  minQuestions?: number;
}

/** Нормализует «сырой» unknown-ответ от LLM в LlmQuizResponse + валидирует. */
export function validateLlmResponse(
  raw: unknown,
  expectedFormat: QuizFormat,
  options: ValidationOptions = {},
): ValidationResult {
  const minQuestions = options.minQuestions ?? MIN_QUESTIONS_PER_FORMAT;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isObject(raw)) {
    return { ok: false, errors: ['root: expected object'], warnings };
  }

  const format = readString(raw['format']);
  if (format !== expectedFormat) {
    errors.push(`format: expected "${expectedFormat}", got "${format ?? 'missing'}"`);
  }

  const questionsRaw = raw['questions'];
  if (!Array.isArray(questionsRaw)) {
    return { ok: false, errors: [...errors, 'questions: expected array'], warnings };
  }
  if (questionsRaw.length < minQuestions) {
    errors.push(`questions: expected at least ${minQuestions}, got ${questionsRaw.length}`);
  }

  const questions: LlmQuestion[] = [];
  for (let i = 0; i < questionsRaw.length; i++) {
    const q = questionsRaw[i];
    const prefix = `questions[${i}]`;
    const qRes = validateQuestion(q, expectedFormat, prefix);
    if (!qRes.ok || qRes.question === undefined) {
      errors.push(...qRes.errors);
      continue;
    }
    questions.push(qRes.question);
    warnings.push(...qRes.warnings);
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  return {
    ok: true,
    response: { format: expectedFormat, questions },
    errors,
    warnings,
  };
}

interface QuestionResult {
  ok: boolean;
  question?: LlmQuestion;
  errors: string[];
  warnings: string[];
}

function validateQuestion(q: unknown, format: QuizFormat, prefix: string): QuestionResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isObject(q)) {
    return { ok: false, errors: [`${prefix}: expected object`], warnings };
  }

  const text = readString(q['text']);
  if (!text || text.trim().length === 0) {
    errors.push(`${prefix}.text: non-empty string required`);
  }

  const optionsRaw = q['options'];
  if (!Array.isArray(optionsRaw) || optionsRaw.length < 2) {
    errors.push(`${prefix}.options: array with at least 2 items required`);
    return { ok: false, errors, warnings };
  }

  const options: LlmOption[] = [];
  for (let j = 0; j < optionsRaw.length; j++) {
    const o = optionsRaw[j];
    const oprefix = `${prefix}.options[${j}]`;
    const oRes = validateOption(o, oprefix);
    if (!oRes.ok || oRes.option === undefined) {
      errors.push(...oRes.errors);
      continue;
    }
    options.push(oRes.option);
  }

  // correctOption: для personality_match — null, иначе целое в диапазоне.
  const correctRaw = q['correctOption'];
  let correctOption: number | null = null;
  if (format === 'archetype_test') {
    if (correctRaw !== null && correctRaw !== undefined) {
      warnings.push(`${prefix}.correctOption: personality_match expects null, got value (ignored)`);
    }
    correctOption = null;
  } else {
    if (typeof correctRaw !== 'number' || !Number.isInteger(correctRaw)) {
      errors.push(`${prefix}.correctOption: integer required for ${format}`);
    } else if (correctRaw < 0 || correctRaw >= options.length) {
      errors.push(`${prefix}.correctOption: out of range [0..${options.length - 1}]`);
    } else {
      correctOption = correctRaw;
    }
  }

  // true_false — ровно 2 варианта, plain.
  if (format === 'true_false' && options.length !== 2) {
    errors.push(`${prefix}.options: true_false expects exactly 2 options, got ${options.length}`);
  }
  // archetype_test — все опции weighted, plain недопустим.
  if (format === 'archetype_test') {
    for (let j = 0; j < options.length; j++) {
      const opt = options[j];
      if (opt === undefined || opt.kind !== 'weighted') {
        errors.push(`${prefix}.options[${j}]: archetype_test requires kind=weighted`);
      }
    }
  } else {
    // Не-personality — все опции plain, weighted недопустим.
    for (let j = 0; j < options.length; j++) {
      const opt = options[j];
      if (opt === undefined || opt.kind !== 'plain') {
        errors.push(`${prefix}.options[${j}]: ${format} requires kind=plain`);
      }
    }
  }

  const difficulty = readString(q['difficulty']);
  if (!isDifficulty(difficulty)) {
    errors.push(
      `${prefix}.difficulty: must be ${difficultyEnum.enumValues.join('|')}, got "${difficulty ?? 'missing'}"`,
    );
  }

  const explanation = readString(q['explanation']) ?? '';
  if (explanation.trim().length === 0) {
    warnings.push(`${prefix}.explanation: empty (accepted but discouraged)`);
  }

  const mediaUrl = readStringOrNull(q['mediaUrl']);
  if (format === 'visual_guess' && !mediaUrl) {
    warnings.push(`${prefix}.mediaUrl: visual_guess expects image URL, got null`);
  }

  const sourceMaterialId = readStringOrNull(q['sourceMaterialId']);
  if (!sourceMaterialId) {
    warnings.push(
      `${prefix}.sourceMaterialId: missing (Data Lineage weakened — question kept, but review recommended)`,
    );
  }
  const sourceQuote = readStringOrNull(q['sourceQuote']);
  if (!sourceQuote) {
    warnings.push(
      `${prefix}.sourceQuote: missing (Data Lineage weakened — question kept, but review recommended)`,
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  const safeDifficulty: Difficulty = isDifficulty(difficulty) ? difficulty : 'medium';

  return {
    ok: true,
    question: {
      text: text ?? '',
      options,
      correctOption,
      difficulty: safeDifficulty,
      explanation,
      mediaUrl,
      sourceMaterialId,
      sourceQuote,
    },
    errors,
    warnings,
  };
}

interface OptionResult {
  ok: boolean;
  option?: LlmOption;
  errors: string[];
}

function validateOption(o: unknown, prefix: string): OptionResult {
  if (!isObject(o)) {
    return { ok: false, errors: [`${prefix}: expected object`] };
  }
  const kind = readString(o['kind']);
  if (kind === 'plain') {
    const text = readString(o['text']);
    if (!text || text.trim().length === 0) {
      return { ok: false, errors: [`${prefix}.text: non-empty string required`] };
    }
    return { ok: true, option: { kind: 'plain', text }, errors: [] };
  }
  if (kind === 'weighted') {
    const text = readString(o['text']);
    if (!text || text.trim().length === 0) {
      return { ok: false, errors: [`${prefix}.text: non-empty string required`] };
    }
    const weights = o['weights'];
    if (!isObject(weights) || Object.keys(weights).length === 0) {
      return { ok: false, errors: [`${prefix}.weights: non-empty object required`] };
    }
    const normalized: Record<string, number> = {};
    for (const [k, v] of Object.entries(weights)) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        return { ok: false, errors: [`${prefix}.weights["${k}"]: number required`] };
      }
      normalized[k] = v;
    }
    return { ok: true, option: { kind: 'weighted', text, weights: normalized }, errors: [] };
  }
  return {
    ok: false,
    errors: [`${prefix}.kind: must be "plain" or "weighted", got "${kind ?? 'missing'}"`],
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Маленькие type-guards, без зависимостей.
// ──────────────────────────────────────────────────────────────────────────

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function readStringOrNull(v: unknown): string | null {
  if (typeof v === 'string') return v;
  return null;
}
