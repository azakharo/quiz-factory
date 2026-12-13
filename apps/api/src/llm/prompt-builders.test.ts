import { describe, it, expect } from 'vitest';
import {
  buildPrompt,
  buildSystemPrompt,
  buildUserPrompt,
  type PromptBuildOptions,
} from './prompt-builders.js';
import type { SourceMaterialSlot, AdaptationProfileSlot } from './schemas.js';

const validUuid = '550e8400-e29b-41d4-a716-446655440000';

const materials: SourceMaterialSlot[] = [
  {
    id: validUuid,
    kind: 'text',
    content: 'SQLite 3.54.1 — компилятор SQL, написанный на C.',
    sourceUrl: 'https://habr.com/ru/articles/1117338/',
    imageUrl: null,
    license: null,
  },
];

const adaptation: AdaptationProfileSlot = {
  preferredDifficulty: 'hard',
  maxQuestionLength: 120,
  toneStyle: 'informal',
  customInstruction: 'Без сленга',
};

const baseOpts: PromptBuildOptions = {
  format: 'fact_quiz',
  topicTitle: 'SQLite 3.54.1',
  sourceMaterials: materials,
};

describe('buildSystemPrompt', () => {
  it('содержит описание формата и правила Data Lineage', () => {
    const s = buildSystemPrompt('fact_quiz', null);
    expect(s).toContain('fact_quiz');
    expect(s).toContain('single_choice');
    expect(s).toContain('sourceMaterialId');
    expect(s).toContain('sourceQuote');
  });

  it('для visual_guess упоминает обязательность медиа', () => {
    const s = buildSystemPrompt('visual_guess', null);
    expect(s).toContain('media_guess');
    expect(s.toLowerCase()).toContain('изображен');
  });

  it('для visual_guess связывает вопрос с конкретной картинкой и ответом', () => {
    const s = buildSystemPrompt('visual_guess', null);
    expect(s).toContain('приложены сами изображения');
    expect(s).toContain('правильный ответ должен быть виден');
    expect(s).toContain('sourceMaterialId');
  });

  it('для archetype_test описывает personality_match и weighted', () => {
    const s = buildSystemPrompt('archetype_test', null);
    expect(s).toContain('personality_match');
    expect(s).toContain('weighted');
    expect(s).toContain('correctOption');
  });

  it('инъецирует параметры адаптации, если переданы', () => {
    const s = buildSystemPrompt('fact_quiz', adaptation);
    expect(s).toContain('hard');
    expect(s).toContain('120');
    expect(s).toContain('informal');
    expect(s).toContain('Без сленга');
  });

  it('без адаптации отдаёт дефолтные параметры', () => {
    const s = buildSystemPrompt('fact_quiz', null);
    expect(s).toContain('средняя сложность');
  });
});

describe('buildUserPrompt', () => {
  it('содержит тему, число вопросов и блоки материалов с id', () => {
    const u = buildUserPrompt(baseOpts);
    expect(u).toContain('«SQLite 3.54.1»');
    expect(u).toContain('5 вопросов');
    expect(u).toContain(validUuid);
    expect(u).toContain(materials[0]?.content ?? '');
    expect(u).toContain(materials[0]?.sourceUrl ?? '');
  });

  it('уваживает questionsCount', () => {
    const u = buildUserPrompt({ ...baseOpts, questionsCount: 7 });
    expect(u).toContain('7 вопросов');
  });

  it('инъецирует существующие is_verified-вопросы как «не дублировать»', () => {
    const u = buildUserPrompt({
      ...baseOpts,
      existingVerified: [
        {
          text: 'Какой язык программирования у SQLite?',
          options: [],
          correctOption: 0,
          archetypeWeights: null,
          difficulty: 'easy',
        },
      ],
    });
    expect(u.toLowerCase()).toContain('уже существующие');
    expect(u).toContain('Какой язык программирования у SQLite?');
  });

  it('обрезает длинный существующий вопрос', () => {
    const long = 'А'.repeat(200);
    const u = buildUserPrompt({
      ...baseOpts,
      existingVerified: [
        {
          text: long,
          options: [],
          correctOption: 0,
          archetypeWeights: null,
          difficulty: 'easy',
        },
      ],
    });
    expect(u).toContain('…');
  });

  it('явно помечает отсутствие материалов', () => {
    const u = buildUserPrompt({ ...baseOpts, sourceMaterials: [] });
    expect(u.toLowerCase()).toContain('отсутствуют');
  });
});

describe('buildPrompt', () => {
  it('возвращает system + user', () => {
    const p = buildPrompt(baseOpts);
    expect(p.system).toContain('fact_quiz');
    expect(p.user).toContain(validUuid);
  });
});
