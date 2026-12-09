import { describe, it, expect } from 'vitest';
import { globalFetchPost, describeHttpError, type HttpResponse } from './transport.js';
import { quizResponseSchema, QUIZ_RESPONSE_SCHEMA_NAME, FORMAT_TO_MECHANIC } from './schemas.js';

describe('globalFetchPost', () => {
  it('является функцией', () => {
    expect(typeof globalFetchPost).toBe('function');
  });
});

describe('describeHttpError', () => {
  it('формирует строку со статусом и телом', async () => {
    const res: HttpResponse = {
      ok: false,
      status: 429,
      headers: {},
      text: async () => '{"error":"rate limit"}',
    };
    const msg = await describeHttpError(res);
    expect(msg).toContain('429');
    expect(msg).toContain('rate limit');
  });

  it('обрезает длинное тело', async () => {
    const long = 'X'.repeat(1000);
    const res: HttpResponse = { ok: false, status: 500, headers: {}, text: async () => long };
    const msg = await describeHttpError(res);
    expect(msg.endsWith('…')).toBe(true);
    expect(msg.length).toBeLessThan(long.length);
  });

  it('не падает, если text() выбрасывает', async () => {
    const res: HttpResponse = {
      ok: false,
      status: 500,
      headers: {},
      text: async () => {
        throw new Error('boom');
      },
    };
    const msg = await describeHttpError(res);
    expect(msg).toContain('500');
  });
});

describe('quizResponseSchema', () => {
  it('объектная схема с format и questions', () => {
    expect(quizResponseSchema.type).toBe('object');
    const props = quizResponseSchema.properties as Record<string, unknown>;
    expect(props).toHaveProperty('format');
    expect(props).toHaveProperty('questions');
  });

  it('additionalProperties: false (требование strict mode)', () => {
    expect(quizResponseSchema.additionalProperties).toBe(false);
  });

  it('format enum содержит все 5 форматов', () => {
    const fmt = quizResponseSchema.properties.format as unknown as { enum: readonly string[] };
    expect([...fmt.enum]).toEqual([
      'fact_quiz',
      'visual_guess',
      'true_false',
      'deep_lore',
      'archetype_test',
    ]);
  });

  it('questions minItems = 1', () => {
    const q = quizResponseSchema.properties.questions as unknown as { minItems: number };
    expect(q.minItems).toBe(1);
  });
});

describe('FORMAT_TO_MECHANIC', () => {
  it('маппит все 5 форматов на механики', () => {
    expect(FORMAT_TO_MECHANIC.fact_quiz).toBe('single_choice');
    expect(FORMAT_TO_MECHANIC.visual_guess).toBe('media_guess');
    expect(FORMAT_TO_MECHANIC.true_false).toBe('single_choice');
    expect(FORMAT_TO_MECHANIC.deep_lore).toBe('single_choice');
    expect(FORMAT_TO_MECHANIC.archetype_test).toBe('personality_match');
  });
});

describe('QUIZ_RESPONSE_SCHEMA_NAME', () => {
  it('константа имени схемы', () => {
    expect(QUIZ_RESPONSE_SCHEMA_NAME).toBe('quiz_questions');
  });
});
