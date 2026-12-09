/**
 * Маршруты приложения в одном месте.
 *
 * Оболочка разделена на две области (PRD §5): `/studio/*` — Студия редактора,
 * `/play/*` — Плеер игрока. Ссылки в компонентах строятся только отсюда.
 */
export const paths = {
  studio: {
    root: '/studio',
    topics: '/studio/topics',
    topic: (topicId: string) => `/studio/topics/${topicId}`,
    topicQuizzes: (topicId: string) => `/studio/topics/${topicId}/quizzes`,
    quiz: (quizId: string) => `/studio/quizzes/${quizId}`,
    adaptation: '/studio/adaptation',
  },
  player: {
    root: '/play',
    quizzes: '/play',
    quiz: (quizId: string) => `/play/quizzes/${quizId}`,
    attempt: (attemptId: string) => `/play/attempts/${attemptId}`,
  },
} as const;
