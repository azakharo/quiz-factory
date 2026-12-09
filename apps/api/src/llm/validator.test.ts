import { describe, it, expect } from 'vitest';
import { validateLlmResponse } from './validator.js';
import type { LlmQuizResponse } from './schemas.js';

const smId = '550e8400-e29b-41d4-a716-446655440000';

/** Минимальный валидный вопрос single_choice. */
function plainQuestion(text: string, correct = 0): Record<string, unknown> {
  return {
    text,
    options: [
      { kind: 'plain', text: 'Вариант A' },
      { kind: 'plain', text: 'Вариант B' },
      { kind: 'plain', text: 'Вариант C' },
      { kind: 'plain', text: 'Вариант D' },
    ],
    correctOption: correct,
    difficulty: 'medium',
    explanation: 'Пояснение',
    mediaUrl: null,
    sourceMaterialId: smId,
    sourceQuote: 'цитата из источника',
  };
}

function weightedQuestion(text: string): Record<string, unknown> {
  return {
    text,
    options: [
      { kind: 'weighted', text: 'Вариант A', weights: { hero: 2, sage: 0 } },
      { kind: 'weighted', text: 'Вариант B', weights: { hero: 0, sage: 2 } },
    ],
    correctOption: null,
    difficulty: 'medium',
    explanation: 'Пояснение',
    mediaUrl: null,
    sourceMaterialId: smId,
    sourceQuote: 'цитата из источника',
  };
}

function response(format: string, questions: unknown[]): Record<string, unknown> {
  return { format, questions };
}

const threePlain = (): unknown[] => [plainQuestion('Q1'), plainQuestion('Q2'), plainQuestion('Q3')];
const threeWeighted = (): unknown[] => [
  weightedQuestion('Q1'),
  weightedQuestion('Q2'),
  weightedQuestion('Q3'),
];

describe('validateLlmResponse — happy path', () => {
  it('принимает валидный fact_quiz с 3+ вопросами', () => {
    const r = validateLlmResponse(response('fact_quiz', threePlain()), 'fact_quiz');
    expect(r.ok).toBe(true);
    expect(r.response?.questions).toHaveLength(3);
    expect(r.response?.questions[0]?.sourceMaterialId).toBe(smId);
  });

  it('принимает archetype_test с weighted опциями и correctOption=null', () => {
    const r = validateLlmResponse(response('archetype_test', threeWeighted()), 'archetype_test');
    expect(r.ok).toBe(true);
    expect(r.response?.questions[0]?.correctOption).toBeNull();
    expect(r.response?.questions[0]?.options[0]?.kind).toBe('weighted');
  });
});

describe('validateLlmResponse — ошибки', () => {
  it('отвергает несовпадающий формат', () => {
    const r = validateLlmResponse(response('true_false', threePlain()), 'fact_quiz');
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('format'))).toBe(true);
  });

  it('отвергает меньше MIN_QUESTIONS_PER_FORMAT вопросов', () => {
    const r = validateLlmResponse(response('fact_quiz', [plainQuestion('Q1')]), 'fact_quiz');
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('at least'))).toBe(true);
  });

  it('отвергает пустой текст вопроса', () => {
    const q = plainQuestion('  ');
    const r = validateLlmResponse(response('fact_quiz', [q, ...threePlain().slice(1)]), 'fact_quiz');
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('text: non-empty'))).toBe(true);
  });

  it('отвергает меньше 2 опций', () => {
    const q = { ...plainQuestion('Q1'), options: [{ kind: 'plain', text: 'only' }] };
    const r = validateLlmResponse(
      response('fact_quiz', [q, ...threePlain().slice(1)]),
      'fact_quiz',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('at least 2'))).toBe(true);
  });

  it('отвергает correctOption вне диапазона', () => {
    const q = { ...plainQuestion('Q1'), correctOption: 99 };
    const r = validateLlmResponse(
      response('fact_quiz', [q, ...threePlain().slice(1)]),
      'fact_quiz',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('out of range'))).toBe(true);
  });

  it('отвергает не-integer correctOption для single_choice', () => {
    const q = { ...plainQuestion('Q1'), correctOption: 1.5 };
    const r = validateLlmResponse(
      response('fact_quiz', [q, ...threePlain().slice(1)]),
      'fact_quiz',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('integer required'))).toBe(true);
  });

  it('true_false требует ровно 2 опции', () => {
    const badExtra: Record<string, unknown> = {
      text: 'Q2',
      options: [
        { kind: 'plain', text: 'A' },
        { kind: 'plain', text: 'B' },
      ],
      correctOption: 0,
      difficulty: 'easy',
      explanation: 'Пояснение',
      mediaUrl: null,
      sourceMaterialId: smId,
      sourceQuote: 'цитата',
    };
    // Делаем невалидный для true_false: 4 опции вместо 2.
    const bad: Record<string, unknown> = {
      ...plainQuestion('Q1'),
      correctOption: 0,
    };
    const r = validateLlmResponse(
      response('true_false', [bad, badExtra, { ...badExtra, text: 'Q3' }]),
      'true_false',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('exactly 2'))).toBe(true);
  });

  it('archetype_test отвергает plain опции', () => {
    const q = plainQuestion('Q1'); // plain, не weighted
    const r = validateLlmResponse(
      response('archetype_test', [q, ...threeWeighted().slice(1)]),
      'archetype_test',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('weighted'))).toBe(true);
  });

  it('не-personality отвергает weighted опции', () => {
    const q = weightedQuestion('Q1');
    const r = validateLlmResponse(
      response('fact_quiz', [q, ...threePlain().slice(1)]),
      'fact_quiz',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('kind=plain'))).toBe(true);
  });

  it('отвергает невалидную difficulty', () => {
    const q = { ...plainQuestion('Q1'), difficulty: 'extreme' };
    const r = validateLlmResponse(
      response('fact_quiz', [q, ...threePlain().slice(1)]),
      'fact_quiz',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('difficulty'))).toBe(true);
  });

  it('отвергает weighted без весов', () => {
    const q: Record<string, unknown> = {
      text: 'Q1',
      options: [
        { kind: 'weighted', text: 'A' },
        { kind: 'weighted', text: 'B', weights: { hero: 1 } },
      ],
      correctOption: null,
      difficulty: 'medium',
      explanation: 'exp',
      mediaUrl: null,
      sourceMaterialId: smId,
      sourceQuote: 'цитата',
    };
    const r = validateLlmResponse(
      response('archetype_test', [q, ...threeWeighted().slice(1)]),
      'archetype_test',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('weights'))).toBe(true);
  });

  it('отвергает weighted с нечисловым весом', () => {
    const q: Record<string, unknown> = {
      text: 'Q1',
      options: [
        { kind: 'weighted', text: 'A', weights: { hero: 'много' as unknown as number } },
        { kind: 'weighted', text: 'B', weights: { hero: 1 } },
      ],
      correctOption: null,
      difficulty: 'medium',
      explanation: 'exp',
      mediaUrl: null,
      sourceMaterialId: smId,
      sourceQuote: 'цитата',
    };
    const r = validateLlmResponse(
      response('archetype_test', [q, ...threeWeighted().slice(1)]),
      'archetype_test',
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('number required'))).toBe(true);
  });

  it('отвергает root не объект', () => {
    expect(validateLlmResponse('string', 'fact_quiz').ok).toBe(false);
    expect(validateLlmResponse(null, 'fact_quiz').ok).toBe(false);
    expect(validateLlmResponse([], 'fact_quiz').ok).toBe(false);
  });

  it('отвергает questions не массив', () => {
    const r = validateLlmResponse({ format: 'fact_quiz', questions: {} }, 'fact_quiz');
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('expected array'))).toBe(true);
  });
});

describe('validateLlmResponse — warnings', () => {
  it('warn при отсутствии sourceMaterialId (Data Lineage ослаблен, но ответ принят)', () => {
    const q = { ...plainQuestion('Q1'), sourceMaterialId: null };
    const r = validateLlmResponse(response('fact_quiz', [q, ...threePlain().slice(1)]), 'fact_quiz');
    expect(r.ok).toBe(true);
    expect(r.warnings.some((w) => w.includes('sourceMaterialId'))).toBe(true);
  });

  it('warn при отсутствии sourceQuote', () => {
    const q = { ...plainQuestion('Q1'), sourceQuote: null };
    const r = validateLlmResponse(response('fact_quiz', [q, ...threePlain().slice(1)]), 'fact_quiz');
    expect(r.ok).toBe(true);
    expect(r.warnings.some((w) => w.includes('sourceQuote'))).toBe(true);
  });

  it('warn для visual_guess без mediaUrl', () => {
    const q = plainQuestion('Q1');
    const r = validateLlmResponse(
      response('visual_guess', [q, ...threePlain().slice(1)]),
      'visual_guess',
    );
    expect(r.ok).toBe(true);
    expect(r.warnings.some((w) => w.includes('mediaUrl'))).toBe(true);
  });

  it('warn для archetype_test при ненулевом correctOption', () => {
    const q = { ...weightedQuestion('Q1'), correctOption: 1 };
    const r = validateLlmResponse(
      response('archetype_test', [q, ...threeWeighted().slice(1)]),
      'archetype_test',
    );
    expect(r.ok).toBe(true);
    expect(r.warnings.some((w) => w.includes('correctOption'))).toBe(true);
  });
});

describe('validateLlmResponse — нормализация', () => {
  it('нормализует веса архетипов в Record<string, number>', () => {
    const r = validateLlmResponse(response('archetype_test', threeWeighted()), 'archetype_test');
    expect(r.ok).toBe(true);
    const o = r.response?.questions[0]?.options[0];
    expect(o?.kind).toBe('weighted');
    if (o?.kind === 'weighted') {
      expect(o.weights.hero).toBe(2);
      expect(typeof o.weights.sage).toBe('number');
    }
  });

  it('сохраняет LlmQuizResponse со всеми полями', () => {
    const r = validateLlmResponse(response('fact_quiz', threePlain()), 'fact_quiz');
    expect(r.ok).toBe(true);
    if (r.ok) {
      const resp = r.response as LlmQuizResponse;
      expect(resp.format).toBe('fact_quiz');
      expect(resp.questions[0]?.difficulty).toBe('medium');
      expect(resp.questions[0]?.sourceQuote).toBe('цитата из источника');
    }
  });
});
