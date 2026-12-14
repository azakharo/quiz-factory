import { describe, it, expect } from 'vitest';
import type {
  AdaptationProfileSlot,
  ExistingVerifiedQuestion,
  LlmClient,
  LlmQuestion,
  SourceMaterialSlot,
} from '../../llm/index.js';
import type { GenerationStage, NewQuestion } from '../../db/schema.js';
import { GenerationStageError, runGenerationPipeline } from './pipeline.js';
import type {
  GenerationJobData,
  GenerationRepository,
  MediaValidator,
  QuestionMediaRef,
  TopicRef,
} from './types.js';

/**
 * Интеграционный тест пайплайна (Этап 5): симуляция падения подэтапа
 * `validating_media` + успешный retry с того же подэтапа без повторного
 * вызова LLM и без потери уже сгенерированных вопросов.
 *
 * PostgreSQL/Redis/BullMQ не требуются: репозиторий, LLM и медиа-валидатор
 * подменены in-memory реализациями (DI).
 */

const TOPIC_ID = '11111111-1111-4111-8111-111111111111';
const QUIZ_ID = '22222222-2222-4222-8222-222222222222';
const MATERIAL_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_MATERIAL_ID = '44444444-4444-4444-8444-444444444444';
const IMAGE_URL = 'https://example.com/pic.jpg';
const FALLBACK_IMAGE_URL = 'https://example.com/fallback.jpg';
const SECOND_IMAGE_URL = 'https://example.com/second.jpg';

const materials: SourceMaterialSlot[] = [
  {
    id: MATERIAL_ID,
    kind: 'text',
    content: 'Dune — роман Фрэнка Герберта, опубликованный в 1965 году.',
    sourceUrl: 'https://example.com/dune',
    imageUrl: null,
    license: null,
  },
  {
    id: OTHER_MATERIAL_ID,
    kind: 'image',
    content: 'Обложка Dune',
    sourceUrl: 'https://example.com/cover',
    imageUrl: FALLBACK_IMAGE_URL,
    license: 'CC BY-SA',
  },
];

const generatedQuestions: LlmQuestion[] = [
  {
    text: 'В каком году опубликован роман Dune?',
    options: [
      { kind: 'plain', text: '1965' },
      { kind: 'plain', text: '1975' },
    ],
    correctOption: 0,
    difficulty: 'easy',
    explanation: 'Роман вышел в 1965 году.',
    mediaUrl: null,
    sourceMaterialId: MATERIAL_ID,
    sourceQuote: 'опубликованный в 1965 году',
  },
  {
    text: 'Что изображено на обложке?',
    options: [
      { kind: 'plain', text: 'Обложка Dune' },
      { kind: 'plain', text: 'Постер другого фильма' },
    ],
    correctOption: 0,
    difficulty: 'medium',
    explanation: 'Это официальная обложка.',
    mediaUrl: IMAGE_URL,
    sourceMaterialId: OTHER_MATERIAL_ID,
    sourceQuote: 'Обложка Dune',
  },
];

/** In-memory репозиторий: фиксирует stage/ошибки и позволяет уронить media-update. */
class FakeRepository implements GenerationRepository {
  readonly stages: GenerationStage[] = [];
  saved: NewQuestion[] = [];
  failed: { stage: GenerationStage; message: string } | null = null;
  finalized = false;
  throwOnMediaUpdate = false;
  readonly mediaUpdates: { id: string; mediaUrl: string | null }[] = [];
  verified: ExistingVerifiedQuestion[] = [];
  adaptationProfile: AdaptationProfileSlot | null = null;
  quizMaterials: SourceMaterialSlot[] = materials;

  async getTopic(topicId: string): Promise<TopicRef | null> {
    return topicId === TOPIC_ID ? { id: TOPIC_ID, title: 'Dune' } : null;
  }

  async listMaterials(): Promise<SourceMaterialSlot[]> {
    return this.quizMaterials;
  }

  async listVerifiedQuestions(): Promise<ExistingVerifiedQuestion[]> {
    return this.verified;
  }

  async getActiveAdaptationProfile(): Promise<AdaptationProfileSlot | null> {
    return this.adaptationProfile;
  }

  async setStage(_quizId: string, stage: GenerationStage): Promise<void> {
    this.stages.push(stage);
  }

  async replaceUnverifiedQuestions(_quizId: string, questions: NewQuestion[]): Promise<void> {
    this.saved = questions;
  }

  async listUnverifiedMediaQuestions(): Promise<QuestionMediaRef[]> {
    return this.saved.map((q, index) => ({
      id: `question-${index}`,
      mediaUrl: q.mediaUrl ?? null,
    }));
  }

  async updateQuestionMedia(questionId: string, mediaUrl: string | null): Promise<void> {
    if (this.throwOnMediaUpdate) {
      throw new Error('media update failed');
    }
    this.mediaUpdates.push({ id: questionId, mediaUrl });
  }

  async finalizeQuiz(): Promise<void> {
    this.finalized = true;
  }

  async failQuiz(_quizId: string, stage: GenerationStage, message: string): Promise<void> {
    this.failed = { stage, message };
  }
}

function createLlmSpy(questions: LlmQuestion[] = generatedQuestions): {
  client: LlmClient;
  calls: number;
  lastUser: string;
  lastSystem: string;
} {
  const state = { calls: 0, lastUser: '', lastSystem: '' };
  const client: LlmClient = {
    async generate(req) {
      state.calls++;
      state.lastUser = req.user;
      state.lastSystem = req.system;
      return {
        response: { format: req.format, questions },
        warnings: [],
      };
    },
  };
  return {
    client,
    get calls() {
      return state.calls;
    },
    get lastUser() {
      return state.lastUser;
    },
    get lastSystem() {
      return state.lastSystem;
    },
  };
}

const availableMedia: MediaValidator = {
  async isAvailable() {
    return true;
  },
};

const job: GenerationJobData = {
  quizId: QUIZ_ID,
  topicId: TOPIC_ID,
  format: 'fact_quiz',
};

describe('runGenerationPipeline', () => {
  it('проходит все подэтапы и финализирует опросник', async () => {
    const repo = new FakeRepository();
    const llm = createLlmSpy();

    const result = await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: availableMedia },
      job,
    );

    expect(result.questionCount).toBe(2);
    expect(repo.stages).toEqual([
      'fetching_context',
      'llm_generating',
      'validating_media',
      'saving',
    ]);
    expect(repo.finalized).toBe(true);
    expect(repo.failed).toBeNull();
    // sourceMaterialId принимается только для материалов темы.
    expect(repo.saved[0]?.sourceMaterialId).toBe(MATERIAL_ID);
    expect(repo.saved[0]?.isVerified).toBe(false);
    // Deeplink на фрагмент статьи считается при сохранении вопроса.
    expect(repo.saved[0]?.sourceDeeplink).toBe(
      `https://example.com/dune#:~:text=${encodeURIComponent('опубликованный в 1965 году')}`,
    );
    // Image-материал не якорится: его content — служебная подпись.
    expect(repo.saved[1]?.sourceDeeplink).toBeNull();
  });

  it('фиксирует failed_stage и retry продолжает с validating_media без повторного LLM', async () => {
    const repo = new FakeRepository();
    repo.throwOnMediaUpdate = true;
    const llm = createLlmSpy();
    // Основное изображение «недоступно», fallback из материалов доступен →
    // пайплайн попытается подменить URL, и падение media-update сымитирует
    // сбой подэтапа validating_media.
    const unavailableMedia: MediaValidator = {
      async isAvailable(url) {
        return url === FALLBACK_IMAGE_URL;
      },
    };

    await expect(
      runGenerationPipeline({ repo, llm: llm.client, mediaValidator: unavailableMedia }, job),
    ).rejects.toBeInstanceOf(GenerationStageError);

    expect(repo.failed).toEqual({
      stage: 'validating_media',
      message: 'media update failed',
    });
    // Вопросы уже сохранены на llm_generating — retry не должен терять данные.
    expect(repo.saved).toHaveLength(2);
    expect(llm.calls).toBe(1);

    const firstRunStages = [...repo.stages];
    repo.throwOnMediaUpdate = false;

    const retryResult = await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: unavailableMedia },
      { ...job, retryFromStage: 'validating_media' },
    );

    expect(retryResult.retriedFrom).toBe('validating_media');
    expect(repo.finalized).toBe(true);
    expect(repo.failed).toEqual({ stage: 'validating_media', message: 'media update failed' });
    // LLM повторно не вызывался.
    expect(llm.calls).toBe(1);
    // Retry начался с validating_media, а не с fetching_context.
    const retryStages = repo.stages.slice(firstRunStages.length);
    expect(retryStages).toEqual(['validating_media', 'saving']);
    // Недоступное изображение заменено fallback-картинкой из материалов темы.
    expect(repo.mediaUpdates).toContainEqual({ id: 'question-1', mediaUrl: FALLBACK_IMAGE_URL });
  });

  it('visual_guess: вопрос без mediaUrl получает fallback-картинку темы', async () => {
    const repo = new FakeRepository();
    const llm = createLlmSpy();

    await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: availableMedia },
      { ...job, format: 'visual_guess' },
    );

    // question-0 пришёл без mediaUrl и с текстовым материалом → подставлен
    // fallback из материалов темы.
    expect(repo.mediaUpdates).toContainEqual({ id: 'question-0', mediaUrl: FALLBACK_IMAGE_URL });
    // question-1 ссылается на image-материал → его URL подставлен и не перезаписан.
    expect(repo.mediaUpdates.some((u) => u.id === 'question-1')).toBe(false);
  });

  it('visual_guess: mediaUrl берётся из image-материала, на который ссылается вопрос', async () => {
    const repo = new FakeRepository();
    // Модель не вернула mediaUrl, но указала image-материал — URL должен
    // подставиться из этого материала (связь вопрос↔картинка).
    const llm = createLlmSpy([
      {
        ...(generatedQuestions[0] as LlmQuestion),
        mediaUrl: null,
        sourceMaterialId: OTHER_MATERIAL_ID,
      },
      { ...(generatedQuestions[1] as LlmQuestion), mediaUrl: null },
    ]);

    await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: availableMedia },
      { ...job, format: 'visual_guess' },
    );

    expect(repo.saved[0]?.mediaUrl).toBe(FALLBACK_IMAGE_URL);
    expect(repo.saved[0]?.sourceMaterialId).toBe(OTHER_MATERIAL_ID);
  });

  it('visual_guess: повтор mediaUrl не подменяется (картинка привязана к тексту вопроса)', async () => {
    const repo = new FakeRepository();
    repo.quizMaterials = [
      ...materials,
      {
        id: '55555555-5555-4555-8555-555555555555',
        kind: 'image',
        content: 'Вторая иллюстрация',
        sourceUrl: 'https://example.com/second',
        imageUrl: SECOND_IMAGE_URL,
        license: 'CC BY-SA',
      },
    ];
    // Модель указала один и тот же image-материал двум вопросам. Вопросы уже
    // сгенерированы по этой картинке, поэтому URL не переписываем.
    const llm = createLlmSpy([
      {
        ...(generatedQuestions[0] as LlmQuestion),
        mediaUrl: FALLBACK_IMAGE_URL,
        sourceMaterialId: OTHER_MATERIAL_ID,
      },
      {
        ...(generatedQuestions[1] as LlmQuestion),
        mediaUrl: FALLBACK_IMAGE_URL,
        sourceMaterialId: OTHER_MATERIAL_ID,
      },
    ]);

    await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: availableMedia },
      { ...job, format: 'visual_guess' },
    );

    expect(repo.mediaUpdates).toEqual([]);
    expect(repo.saved.map((q) => q.mediaUrl)).toEqual([FALLBACK_IMAGE_URL, FALLBACK_IMAGE_URL]);
  });

  it('не-media формат: вопрос без mediaUrl остаётся без картинки', async () => {
    const repo = new FakeRepository();
    const llm = createLlmSpy();

    await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: availableMedia },
      { ...job, format: 'fact_quiz' },
    );

    expect(repo.mediaUpdates.some((u) => u.id === 'question-0')).toBe(false);
  });

  it('regenerate запрашивает только недостающие вопросы (за вычетом is_verified)', async () => {
    const repo = new FakeRepository();
    repo.verified = [
      {
        text: 'Проверенный вопрос 1',
        options: ['a', 'b'],
        correctOption: 0,
        archetypeWeights: null,
        difficulty: 'easy',
      },
      {
        text: 'Проверенный вопрос 2',
        options: ['c', 'd'],
        correctOption: 1,
        archetypeWeights: null,
        difficulty: 'medium',
      },
    ];
    const llm = createLlmSpy();

    await runGenerationPipeline(
      { repo, llm: llm.client, mediaValidator: availableMedia },
      { ...job, regenerate: true },
    );

    // DEFAULT_QUESTIONS_COUNT = 5, два вопроса уже подтверждены → запрос на 3.
    expect(llm.lastUser).toContain('Сгенерируй 3 вопросов');
    expect(llm.lastUser).toContain('Проверенный вопрос 1');
  });

  it('инъецирует активный профиль адаптации в системный промпт (Этап 8)', async () => {
    const repo = new FakeRepository();
    repo.adaptationProfile = {
      preferredDifficulty: 'hard',
      maxQuestionLength: 90,
      toneStyle: 'formal',
      customInstruction: 'Без сленга',
    };
    const llm = createLlmSpy();

    await runGenerationPipeline({ repo, llm: llm.client, mediaValidator: availableMedia }, job);

    expect(llm.lastSystem).toContain('hard');
    expect(llm.lastSystem).toContain('90');
    expect(llm.lastSystem).toContain('formal');
    expect(llm.lastSystem).toContain('Без сленга');
  });
});
