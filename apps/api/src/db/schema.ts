import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ──────────────────────────────────────────────────────────────────────────
// Enum'ы (ADR §3.2, §3.4, §4; PRD §4.3, §4.5)
// ──────────────────────────────────────────────────────────────────────────

/** Формат опросника — 5 форматов генерации (ADR §3.2). */
export const quizFormatEnum = pgEnum('quiz_format', [
  'fact_quiz',
  'visual_guess',
  'true_false',
  'deep_lore',
  'archetype_test',
]);

/** Игровая механика (PRD §4.3). */
export const quizMechanicEnum = pgEnum('quiz_mechanic', [
  'single_choice',
  'media_guess',
  'personality_match',
]);

/** Жизненный цикл опросника (PRD §4.5). */
export const quizStatusEnum = pgEnum('quiz_status', [
  'generating',
  'error',
  'draft',
  'in_review',
  'ready',
]);

/** Подэтапы пайплайна генерации (ADR §3.2). */
export const generationStageEnum = pgEnum('generation_stage', [
  'fetching_context',
  'llm_generating',
  'validating_media',
  'saving',
]);

/** Тип исходного материала (ADR §4: source_materials.kind). */
export const sourceMaterialKindEnum = pgEnum('source_material_kind', ['text', 'image']);

/** Сложность вопроса для runtime-адаптации (ADR §3.4). */
export const difficultyEnum = pgEnum('difficulty', ['easy', 'medium', 'hard']);

// ──────────────────────────────────────────────────────────────────────────
// Таблицы (ADR §4)
// ──────────────────────────────────────────────────────────────────────────

/** Трендовые темы с метриками популярности (ADR §3.1, §4). */
export const topics = pgTable('topics', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: varchar('title', { length: 512 }).notNull(),
  // категория Хабра
  source: varchar('source', { length: 128 }).notNull(),
  upvotes: integer('upvotes').notNull().default(0),
  comments: integer('comments').notNull().default(0),
  postUrl: text('post_url').notNull(),
  hoursAgo: integer('hours_ago').notNull().default(0),
  trendScore: integer('trend_score').notNull().default(0),
  imageUrl: text('image_url'),
  discoveredAt: timestamp('discovered_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Атомарные блоки фактуры, привязанные к теме (ADR §3.3). */
export const sourceMaterials = pgTable('source_materials', {
  id: uuid('id').primaryKey().defaultRandom(),
  topicId: uuid('topic_id')
    .notNull()
    .references(() => topics.id, { onDelete: 'cascade' }),
  kind: sourceMaterialKindEnum('kind').notNull().default('text'),
  content: text('content').notNull(),
  sourceUrl: text('source_url').notNull(),
  imageUrl: text('image_url'),
  license: varchar('license', { length: 256 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Опросники по теме (ADR §3.2, §4). */
export const quizzes = pgTable('quizzes', {
  id: uuid('id').primaryKey().defaultRandom(),
  topicId: uuid('topic_id')
    .notNull()
    .references(() => topics.id, { onDelete: 'cascade' }),
  format: quizFormatEnum('format').notNull(),
  mechanic: quizMechanicEnum('mechanic').notNull(),
  status: quizStatusEnum('status').notNull().default('generating'),
  generationStage: generationStageEnum('generation_stage'),
  failedStage: generationStageEnum('failed_stage'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Вопросы опросника с привязкой к источнику (ADR §3.3, §4). */
export const questions = pgTable('questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  quizId: uuid('quiz_id')
    .notNull()
    .references(() => quizzes.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  // Варианты ответов. Для single_choice/media_guess — массив строк;
  // для personality_match — может содержать метаданные архетипов.
  options: jsonb('options').notNull(),
  // Индекс правильного ответа (для single_choice/media_guess).
  // NULL для personality_match (нет «неправильных» ответов).
  correctOption: integer('correct_option'),
  // Веса архетипов по вариантам для personality_match.
  archetypeWeights: jsonb('archetype_weights'),
  difficulty: difficultyEnum('difficulty').notNull().default('medium'),
  mediaUrl: text('media_url'),
  explanation: text('explanation'),
  sourceMaterialId: uuid('source_material_id').references(() => sourceMaterials.id, {
    onDelete: 'set null',
  }),
  sourceQuote: text('source_quote'),
  // Ссылка на первоисточник, открытая на цитате/абзаце (Text Fragments).
  // Считается один раз при сохранении вопроса; `null` — ссылка без якоря.
  sourceDeeplink: text('source_deeplink'),
  // Защита проверенных фактов от перезаписи при перегенерации (ADR §3.3).
  isVerified: boolean('is_verified').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** История прохождений игроками (ADR §3.4, §4). */
export const quizAttempts = pgTable('quiz_attempts', {
  id: uuid('id').primaryKey().defaultRandom(),
  quizId: uuid('quiz_id')
    .notNull()
    .references(() => quizzes.id, { onDelete: 'cascade' }),
  answers: jsonb('answers').notNull(),
  score: integer('score').notNull().default(0),
  // Траектория сложности по вопросам для отображения в результатах.
  difficultyTrace: jsonb('difficulty_trace').notNull(),
  result: text('result').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Активные правила генерации — System Profile (ADR §3.4). */
export const adaptationProfiles = pgTable('adaptation_profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 128 }).notNull(),
  preferredDifficulty: difficultyEnum('preferred_difficulty').notNull().default('medium'),
  maxQuestionLength: integer('max_question_length').notNull().default(200),
  toneStyle: varchar('tone_style', { length: 64 }).notNull().default('neutral'),
  customInstruction: text('custom_instruction'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Журнал изменений профиля адаптации (ADR §3.4). */
export const adaptationLogs = pgTable('adaptation_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  profileId: uuid('profile_id')
    .notNull()
    .references(() => adaptationProfiles.id, { onDelete: 'cascade' }),
  changedField: varchar('changed_field', { length: 128 }).notNull(),
  oldValue: text('old_value'),
  newValue: text('new_value'),
  // reason="manual" — ручное изменение; reason="auto" — выведено из правок редактора.
  reason: varchar('reason', { length: 32 }).notNull().default('manual'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ──────────────────────────────────────────────────────────────────────────
// Relations
// ──────────────────────────────────────────────────────────────────────────

export const topicsRelations = relations(topics, ({ many }) => ({
  sourceMaterials: many(sourceMaterials),
  quizzes: many(quizzes),
}));

export const sourceMaterialsRelations = relations(sourceMaterials, ({ one, many }) => ({
  topic: one(topics, {
    fields: [sourceMaterials.topicId],
    references: [topics.id],
  }),
  questions: many(questions),
}));

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  topic: one(topics, {
    fields: [quizzes.topicId],
    references: [topics.id],
  }),
  questions: many(questions),
  attempts: many(quizAttempts),
}));

export const questionsRelations = relations(questions, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [questions.quizId],
    references: [quizzes.id],
  }),
  sourceMaterial: one(sourceMaterials, {
    fields: [questions.sourceMaterialId],
    references: [sourceMaterials.id],
  }),
}));

export const quizAttemptsRelations = relations(quizAttempts, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizAttempts.quizId],
    references: [quizzes.id],
  }),
}));

export const adaptationProfilesRelations = relations(adaptationProfiles, ({ many }) => ({
  logs: many(adaptationLogs),
}));

export const adaptationLogsRelations = relations(adaptationLogs, ({ one }) => ({
  profile: one(adaptationProfiles, {
    fields: [adaptationLogs.profileId],
    references: [adaptationProfiles.id],
  }),
}));

// ──────────────────────────────────────────────────────────────────────────
// Типы
// ──────────────────────────────────────────────────────────────────────────

/** Значения enum'ов — удобные union-типы для использования в модулях (без
 *  обращения к `typeof xxxEnum.enumValues[number]` в каждом месте). */
export type QuizFormat = (typeof quizFormatEnum.enumValues)[number];
export type QuizMechanic = (typeof quizMechanicEnum.enumValues)[number];
export type QuizStatus = (typeof quizStatusEnum.enumValues)[number];
export type GenerationStage = (typeof generationStageEnum.enumValues)[number];
export type SourceMaterialKind = (typeof sourceMaterialKindEnum.enumValues)[number];
export type Difficulty = (typeof difficultyEnum.enumValues)[number];

export type Topic = typeof topics.$inferSelect;
export type NewTopic = typeof topics.$inferInsert;

export type SourceMaterial = typeof sourceMaterials.$inferSelect;
export type NewSourceMaterial = typeof sourceMaterials.$inferInsert;

export type Quiz = typeof quizzes.$inferSelect;
export type NewQuiz = typeof quizzes.$inferInsert;

export type Question = typeof questions.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;

export type QuizAttempt = typeof quizAttempts.$inferSelect;
export type NewQuizAttempt = typeof quizAttempts.$inferInsert;

export type AdaptationProfile = typeof adaptationProfiles.$inferSelect;
export type NewAdaptationProfile = typeof adaptationProfiles.$inferInsert;

export type AdaptationLog = typeof adaptationLogs.$inferSelect;
export type NewAdaptationLog = typeof adaptationLogs.$inferInsert;
