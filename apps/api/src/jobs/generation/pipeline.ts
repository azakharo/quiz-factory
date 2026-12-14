/**
 * Пайплайн генерации одного опросника (Этап 5, ADR §3.2).
 *
 * Подэтапы выполняются последовательно:
 *   fetching_context → llm_generating → validating_media → saving
 *
 * Каждый подэтап перед запуском пишет `generation_stage` в БД. При сбое
 * пайплайн фиксирует `error`/`failed_stage`/`error_message` и пробрасывает
 * ошибку дальше — BullMQ помечает джобу как failed, но остальные 4 джобы
 * (по другим форматам) продолжают работать независимо.
 *
 * Retry: `retryFromStage` позволяет продолжить с упавшего подэтапа. Данные,
 * созданные на предыдущих подэтапах, сохраняются в БД:
 *   - `llm_generating` сразу пишет сгенерированные вопросы (is_verified=false);
 *   - `validating_media` обновляет `media_url` у сохранённых вопросов;
 *   - `saving` финализирует опросник (status=draft).
 * Поэтому retry с `validating_media`/`saving` не вызывает LLM повторно,
 * а `is_verified`-вопросы редактора никогда не удаляются.
 */

import {
  buildPrompt,
  DEFAULT_QUESTIONS_COUNT,
  MIN_QUESTIONS_PER_FORMAT,
  type LlmQuestion,
  type LlmQuizResponse,
  type SourceMaterialSlot,
} from '../../llm/index.js';
import type { GenerationStage, NewQuestion } from '../../db/schema.js';
import { buildSourceDeeplink } from '../../modules/source_materials/deeplink.js';
import {
  GENERATION_STAGE_ORDER,
  type GenerationDeps,
  type GenerationJobData,
  type GenerationPipelineResult,
} from './types.js';

/** Ошибка подэтапа: несёт стадию, на которой произошёл сбой. */
export class GenerationStageError extends Error {
  readonly stage: GenerationStage;
  override readonly cause?: unknown;

  constructor(stage: GenerationStage, message: string, cause?: unknown) {
    super(message);
    this.name = 'GenerationStageError';
    this.stage = stage;
    if (cause !== undefined) this.cause = cause;
  }
}

/** Контекст темы, загружаемый на `fetching_context`. */
interface LoadedContext {
  topicTitle: string;
  materials: SourceMaterialSlot[];
}

/** Выполняет пайплайн целиком (или с указанного подэтапа при retry). */
export async function runGenerationPipeline(
  deps: GenerationDeps,
  job: GenerationJobData,
): Promise<GenerationPipelineResult> {
  const startStage: GenerationStage = job.retryFromStage ?? 'fetching_context';
  const startIndex = GENERATION_STAGE_ORDER.indexOf(startStage);
  const shouldRun = (stage: GenerationStage) => GENERATION_STAGE_ORDER.indexOf(stage) >= startIndex;

  let currentStage: GenerationStage = startStage;
  let questionCount: number;

  try {
    // Контекст нужен на любом подэтапе (retry тоже стартует с чтения темы
    // и материалов), но `generation_stage` пишем только при первичном проходе.
    if (shouldRun('fetching_context')) {
      await deps.repo.setStage(job.quizId, 'fetching_context');
    }
    const context = await loadContext(deps, job.topicId);

    if (shouldRun('llm_generating')) {
      currentStage = 'llm_generating';
      await deps.repo.setStage(job.quizId, currentStage);
      questionCount = await generateAndPersist(deps, job, context);
    } else {
      // Для retry с validating_media/saving число вопросов уже в БД.
      questionCount = (await deps.repo.listUnverifiedMediaQuestions(job.quizId)).length;
    }

    if (shouldRun('validating_media')) {
      currentStage = 'validating_media';
      await deps.repo.setStage(job.quizId, currentStage);
      await validateMedia(deps, job.quizId, job.format, context.materials);
    }

    if (shouldRun('saving')) {
      currentStage = 'saving';
      await deps.repo.setStage(job.quizId, currentStage);
      await deps.repo.finalizeQuiz(job.quizId);
    }

    deps.logger?.info(
      { quizId: job.quizId, format: job.format, retriedFrom: job.retryFromStage, questionCount },
      'Quiz generation pipeline completed',
    );

    return {
      quizId: job.quizId,
      format: job.format,
      questionCount,
      ...(job.retryFromStage ? { retriedFrom: job.retryFromStage } : {}),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Фиксация сбоя не должна маскировать исходную ошибку.
    await deps.repo.failQuiz(job.quizId, currentStage, message).catch((failErr: unknown) => {
      deps.logger?.error(
        { quizId: job.quizId, stage: currentStage, err: failErr },
        'Failed to persist quiz generation error',
      );
    });
    deps.logger?.error(
      { quizId: job.quizId, format: job.format, stage: currentStage, err },
      'Quiz generation stage failed',
    );
    throw err instanceof GenerationStageError
      ? err
      : new GenerationStageError(currentStage, message, err);
  }
}

async function loadContext(deps: GenerationDeps, topicId: string): Promise<LoadedContext> {
  const topic = await deps.repo.getTopic(topicId);
  if (!topic) {
    throw new Error(`Topic ${topicId} not found`);
  }
  const materials = await deps.repo.listMaterials(topicId);
  if (materials.length === 0) {
    throw new Error(`Topic ${topicId} has no source materials`);
  }
  return { topicTitle: topic.title, materials };
}

/** Вызов LLM и атомарная запись неверифицированных вопросов. */
async function generateAndPersist(
  deps: GenerationDeps,
  job: GenerationJobData,
  context: LoadedContext,
): Promise<number> {
  const verified = await deps.repo.listVerifiedQuestions(job.quizId);
  // Перегенерация генерирует только недостающие вопросы: проверенные
  // редактором вопросы не перезаписываются (ADR §3.3).
  const questionsCount = job.regenerate
    ? Math.max(0, DEFAULT_QUESTIONS_COUNT - verified.length)
    : DEFAULT_QUESTIONS_COUNT;

  if (questionsCount === 0) {
    // Все вопросы уже подтверждены — генерировать нечего; убираем черновики.
    await deps.repo.replaceUnverifiedQuestions(job.quizId, []);
    return 0;
  }

  // Активный профиль адаптации редактора инъецируется в системный промпт
  // (Этап 8, ADR §3.4). Если профиля нет — генерация идёт с дефолтами.
  const adaptationProfile = await deps.repo.getActiveAdaptationProfile();

  const prompt = buildPrompt({
    format: job.format,
    topicTitle: context.topicTitle,
    sourceMaterials: context.materials,
    existingVerified: verified,
    adaptationProfile,
    questionsCount,
  });

  const { response, warnings } = await deps.llm.generate({
    format: job.format,
    system: prompt.system,
    user: prompt.user,
    // visual_guess генерируется по самим картинкам: модель должна видеть
    // изображения, а не только их URL в текстовом промпте (PRD §4.3).
    ...(job.format === 'visual_guess'
      ? {
          images: context.materials
            .filter((m) => m.kind === 'image' && m.imageUrl)
            .map((m) => ({ url: m.imageUrl as string, materialId: m.id, label: m.content })),
        }
      : {}),
    // Порог валидации привязан к запрошенному числу вопросов: при
    // перегенерации оно может быть меньше MIN_QUESTIONS_PER_FORMAT.
    minQuestions: Math.min(MIN_QUESTIONS_PER_FORMAT, questionsCount),
  });
  if (warnings.length > 0) {
    deps.logger?.warn({ quizId: job.quizId, warnings }, 'LLM response warnings');
  }

  const questions = toNewQuestions(job.quizId, response, context.materials, job.format);
  await deps.repo.replaceUnverifiedQuestions(job.quizId, questions);
  return questions.length;
}

/**
 * `validating_media`: гарантирует, что у вопросов валидный `media_url`.
 *
 *   - недоступный URL (404/сеть) заменяется fallback-картинкой темы или null;
 *   - для `visual_guess` (механика media_guess) картинка обязательна: если
 *     модель вернула null, вопрос получает fallback-картинку из материалов
 *     темы. Без этого media_guess-опросник нарушает PRD §4.3 (угадывание по
 *     изображению).
 */
async function validateMedia(
  deps: GenerationDeps,
  quizId: string,
  format: GenerationJobData['format'],
  materials: SourceMaterialSlot[],
): Promise<void> {
  const imagePool = [
    ...new Set(
      materials.filter((m) => m.kind === 'image' && m.imageUrl).map((m) => m.imageUrl as string),
    ),
  ];
  const requiresMedia = format === 'visual_guess';
  const availability = new Map<string, boolean>();
  const isAvailable = async (url: string): Promise<boolean> => {
    const cached = availability.get(url);
    if (cached !== undefined) return cached;
    const ok = await deps.mediaValidator.isAvailable(url).catch(() => false);
    availability.set(url, ok);
    return ok;
  };

  // Картинки, уже выданные вопросам опросника: при подстановке изображения
  // вопросу без медиа не повторяем уже занятые образы.
  const used = new Set<string>();
  let cursor = 0;
  const takeUnusedAvailable = async (exclude: string | null): Promise<string | null> => {
    for (let step = 0; step < imagePool.length; step++) {
      const index = (cursor + step) % imagePool.length;
      const url = imagePool[index] as string;
      if (url === exclude || used.has(url)) continue;
      if (await isAvailable(url)) {
        cursor = index + 1;
        return url;
      }
    }
    return null;
  };

  const questions = await deps.repo.listUnverifiedMediaQuestions(quizId);
  for (const question of questions) {
    if (question.mediaUrl) {
      // Вопрос уже привязан к конкретной картинке (visual_guess генерируется по
      // самим изображениям): не подменяем URL даже при повторе, иначе текст
      // вопроса перестанет соответствовать изображению. Меняем только
      // недоступный URL.
      if (await isAvailable(question.mediaUrl)) {
        used.add(question.mediaUrl);
        continue;
      }
      const replacement = await takeUnusedAvailable(question.mediaUrl);
      if (replacement) {
        await deps.repo.updateQuestionMedia(question.id, replacement);
        used.add(replacement);
      } else {
        await deps.repo.updateQuestionMedia(question.id, null);
      }
      continue;
    }

    // media_guess без картинки: подставляем свободную картинку темы.
    if (!requiresMedia) continue;
    const assigned = await takeUnusedAvailable(null);
    if (assigned) {
      await deps.repo.updateQuestionMedia(question.id, assigned);
      used.add(assigned);
    }
  }
}

/**
 * Маппинг ответа LLM в строки `questions`:
 *   - `options` — всегда массив строк;
 *   - `archetypeWeights` — параллельный массив весов (personality_match);
 *   - `sourceMaterialId` принимается только если он реально есть среди
 *     материалов темы (защита от галлюцинированного UUID / нарушения FK).
 */
function toNewQuestions(
  quizId: string,
  response: LlmQuizResponse,
  materials: SourceMaterialSlot[],
  format: GenerationJobData['format'],
): NewQuestion[] {
  const materialIds = new Set(materials.map((m) => m.id));
  const imageById = new Map(
    materials
      .filter((m) => m.kind === 'image' && m.imageUrl)
      .map((m) => [m.id, m.imageUrl as string]),
  );
  const imageMaterialByUrl = new Map(
    materials.filter((m) => m.kind === 'image' && m.imageUrl).map((m) => [m.imageUrl as string, m]),
  );
  const materialById = new Map(materials.map((m) => [m.id, m]));
  return response.questions.map((q: LlmQuestion): NewQuestion => {
    // visual_guess: вопрос обязан ссылаться на картинку, по которой он задан.
    // Приводим mediaUrl и sourceMaterialId к одному image-блоку, даже если
    // модель указала только одно из них.
    const imageUrlFromMaterial = q.sourceMaterialId
      ? (imageById.get(q.sourceMaterialId) ?? null)
      : null;
    const imageMaterial = q.mediaUrl ? imageMaterialByUrl.get(q.mediaUrl) : undefined;
    const resolvedMediaUrl =
      format === 'visual_guess'
        ? (imageUrlFromMaterial ?? imageMaterial?.imageUrl ?? null)
        : q.mediaUrl;
    const sourceMaterialId =
      format === 'visual_guess' && resolvedMediaUrl
        ? (imageMaterialByUrl.get(resolvedMediaUrl)?.id ?? null)
        : q.sourceMaterialId && materialIds.has(q.sourceMaterialId)
          ? q.sourceMaterialId
          : null;
    const archetypeWeights =
      q.options.length > 0 && q.options[0]?.kind === 'weighted'
        ? q.options.map((o) => (o.kind === 'weighted' ? o.weights : {}))
        : null;
    // Фрагмент статьи имеет смысл только для текстового материала: у image-блока
    // `content` — служебная подпись, которой нет на странице.
    const sourceMaterial = sourceMaterialId ? materialById.get(sourceMaterialId) : undefined;
    const sourceDeeplink =
      sourceMaterial && sourceMaterial.kind === 'text'
        ? buildSourceDeeplink(sourceMaterial.sourceUrl, q.sourceQuote, sourceMaterial.content)
        : null;
    return {
      quizId,
      text: q.text,
      options: q.options.map((o) => o.text),
      correctOption: q.correctOption,
      archetypeWeights,
      difficulty: q.difficulty,
      mediaUrl: resolvedMediaUrl,
      explanation: q.explanation,
      sourceMaterialId,
      sourceQuote: q.sourceQuote,
      sourceDeeplink,
      isVerified: false,
    };
  });
}
