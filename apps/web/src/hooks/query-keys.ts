/**
 * Иерархия ключей кэша TanStack Query.
 *
 * Ключи вложены иерархически: инвалидация `topics.all` сбрасывает и список,
 * и материалы, и статусы генерации по любой теме. Ветка `quizzes` покрывает
 * опросник и его вопросы: `quizzes.all` инвалидирует оба уровня сразу.
 */
export const queryKeys = {
  health: ['health'] as const,
  topics: {
    all: ['topics'] as const,
    detail: (topicId: string) => ['topics', topicId] as const,
    materials: (topicId: string) => ['topics', topicId, 'materials'] as const,
    quizzes: (topicId: string) => ['topics', topicId, 'quizzes'] as const,
  },
  quizzes: {
    all: ['quizzes'] as const,
    detail: (quizId: string) => ['quizzes', quizId] as const,
    questions: (quizId: string) => ['quizzes', quizId, 'questions'] as const,
  },
  questions: {
    detail: (questionId: string) => ['questions', questionId] as const,
  },
  attempts: {
    detail: (attemptId: string) => ['attempts', attemptId] as const,
  },
  adaptation: {
    profile: ['adaptation'] as const,
    logs: (limit: number) => ['adaptation', 'logs', limit] as const,
  },
} as const;
