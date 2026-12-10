import type {
  AdaptationLogDto,
  AdaptationProfileDto,
  AttemptDetailDto,
  AttemptReviewDto,
  PlayerCatalogDto,
  PlayerQuizContextDto,
  QuestionDto,
  QuizDto,
  SourceMaterialDto,
  TopicDto,
} from '@quiz-factory/shared';
import type {
  AdaptationLog,
  AdaptationProfile,
  AttemptDetail,
  AttemptReview,
  PlayerCatalog,
  PlayerQuizContext,
  Question,
  Quiz,
  SourceMaterial,
  Topic,
} from '../types/models';

/**
 * Граница API: проводной формат (ISO-строки) → доменные модели с `Date`.
 *
 * По правилу архитектуры (doc/architecture.md §5) конвертация выполняется
 * только здесь; компоненты и хуки работают с нативными `Date`.
 */

export function toTopic(dto: TopicDto): Topic {
  return { ...dto, discoveredAt: new Date(dto.discoveredAt) };
}

export function toSourceMaterial(dto: SourceMaterialDto): SourceMaterial {
  return { ...dto, createdAt: new Date(dto.createdAt) };
}

export function toQuiz(dto: QuizDto): Quiz {
  return { ...dto, createdAt: new Date(dto.createdAt), updatedAt: new Date(dto.updatedAt) };
}

export function toQuestion(dto: QuestionDto): Question {
  return { ...dto, createdAt: new Date(dto.createdAt), updatedAt: new Date(dto.updatedAt) };
}

export function toAttemptDetail(dto: AttemptDetailDto): AttemptDetail {
  return { ...dto, createdAt: new Date(dto.createdAt) };
}

export function toAdaptationProfile(dto: AdaptationProfileDto): AdaptationProfile {
  return { ...dto, createdAt: new Date(dto.createdAt), updatedAt: new Date(dto.updatedAt) };
}

export function toAdaptationLog(dto: AdaptationLogDto): AdaptationLog {
  return { ...dto, createdAt: new Date(dto.createdAt) };
}

export function toPlayerCatalog(dto: PlayerCatalogDto): PlayerCatalog {
  return {
    counts: dto.counts,
    topics: dto.topics.map(({ topic, quizzes, readyCount }) => ({
      topic: toTopic(topic),
      quizzes: quizzes.map(toQuiz),
      readyCount,
    })),
  };
}

export function toPlayerQuizContext(dto: PlayerQuizContextDto): PlayerQuizContext {
  return {
    quiz: toQuiz(dto.quiz),
    topic: toTopic(dto.topic),
    questionCount: dto.questionCount,
    canPlay: dto.canPlay,
  };
}

export function toAttemptReview(dto: AttemptReviewDto): AttemptReview {
  return {
    attempt: toAttemptDetail(dto.attempt),
    quiz: toQuiz(dto.quiz),
    topic: toTopic(dto.topic),
    questions: dto.questions.map(toQuestion),
    relatedQuizzes: dto.relatedQuizzes.map(toQuiz),
  };
}
