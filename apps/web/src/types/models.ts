import type {
  AdaptationProfileDto,
  AttemptDetailDto,
  EditorialQuizStatus as SharedEditorialQuizStatus,
  QuestionDto,
  QuizDto,
  SourceMaterialDto,
  TopicDto,
} from '@quiz-factory/shared';

/**
 * Доменные модели UI.
 *
 * Отличаются от DTO только типами дат: внутри приложения работаем с `Date`.
 * Перечисления выводятся из проводных DTO, чтобы литералы не дублировались.
 */

export type Difficulty = QuestionDto['difficulty'];
export type QuizFormat = QuizDto['format'];
export type QuizMechanic = QuizDto['mechanic'];
export type QuizStatus = QuizDto['status'];
export type EditorialQuizStatus = SharedEditorialQuizStatus;
export type GenerationStage = NonNullable<QuizDto['generationStage']>;
export type AttemptStatus = AttemptDetailDto['status'];

export type Topic = Omit<TopicDto, 'discoveredAt'> & { discoveredAt: Date };

export type SourceMaterial = Omit<SourceMaterialDto, 'createdAt'> & { createdAt: Date };

export type Quiz = Omit<QuizDto, 'createdAt' | 'updatedAt'> & {
  createdAt: Date;
  updatedAt: Date;
};

export type Question = Omit<QuestionDto, 'createdAt' | 'updatedAt'> & {
  createdAt: Date;
  updatedAt: Date;
};

export type AttemptDetail = Omit<AttemptDetailDto, 'createdAt'> & { createdAt: Date };

export type AdaptationProfile = Omit<AdaptationProfileDto, 'createdAt' | 'updatedAt'> & {
  createdAt: Date;
  updatedAt: Date;
};

export type AdaptationLog = {
  id: string;
  profileId: string;
  changedField: string;
  oldValue: string | null;
  newValue: string | null;
  reason: string;
  createdAt: Date;
};

/* ── Плеер игрока (Этап 11) ─────────────────────────────────────────────── */

/** Тема каталога: метрики и все пять форматов её опросников. */
export type PlayerCatalogTopic = {
  topic: Topic;
  quizzes: Quiz[];
  readyCount: number;
};

export type PlayerCatalog = {
  counts: {
    topics: number;
    readyQuizzes: number;
  };
  topics: PlayerCatalogTopic[];
};

export type PlayerQuizContext = {
  quiz: Quiz;
  topic: Topic;
  questionCount: number;
  canPlay: boolean;
};

export type AttemptReview = {
  attempt: AttemptDetail;
  quiz: Quiz;
  topic: Topic;
  questions: Question[];
  relatedQuizzes: Quiz[];
};
