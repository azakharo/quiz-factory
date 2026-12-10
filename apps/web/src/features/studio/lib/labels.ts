import type {
  Difficulty,
  EditorialQuizStatus,
  GenerationStage,
  QuizFormat,
  QuizMechanic,
  QuizStatus,
} from '../../../types/models';

/**
 * Подписи студии. Пять форматов и четыре подэтапа — это словарь продукта,
 * поэтому он живёт в одном месте, а не повторяется в компонентах.
 */

export const QUIZ_FORMAT_LABELS: Record<QuizFormat, { title: string; description: string }> = {
  fact_quiz: {
    title: 'Викторина на факты',
    description: 'Проверка знания фактов по теме',
  },
  visual_guess: {
    title: 'Угадай по изображению',
    description: 'Медиа-вопрос с картинкой из материалов',
  },
  true_false: {
    title: 'Правда или миф',
    description: 'Утверждение и два варианта ответа',
  },
  deep_lore: {
    title: 'Детали и контекст',
    description: 'Сложные вопросы по производству и сюжету',
  },
  archetype_test: {
    title: 'Кто ты из темы',
    description: 'Личностный тест с весами архетипов',
  },
};

export const QUIZ_MECHANIC_LABELS: Record<QuizMechanic, string> = {
  single_choice: 'Выбор ответа',
  media_guess: 'Угадывание по изображению',
  personality_match: 'Шкала архетипов',
};

export const QUIZ_STATUS_LABELS: Record<QuizStatus, string> = {
  generating: 'Выполняется',
  error: 'Ошибка',
  draft: 'Черновик',
  in_review: 'На проверке',
  ready: 'Готов',
};

/** Порядок подэтапов пайплайна — он же порядок колонок матрицы генерации. */
export const STAGE_ORDER: readonly GenerationStage[] = [
  'fetching_context',
  'llm_generating',
  'validating_media',
  'saving',
] as const;

export const STAGE_LABELS: Record<GenerationStage, { full: string; short: string }> = {
  fetching_context: { full: 'Сбор фактуры', short: 'Фактура' },
  llm_generating: { full: 'Генерация вопросов', short: 'Генерация' },
  validating_media: { full: 'Проверка медиа', short: 'Медиа' },
  saving: { full: 'Сохранение', short: 'Сохранение' },
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Лёгкий',
  medium: 'Средний',
  hard: 'Сложный',
};

export const DIFFICULTY_VALUES: readonly Difficulty[] = ['easy', 'medium', 'hard'] as const;

/**
 * Действия редактора по жизненному циклу — зеркало backend-таблицы
 * `transitions.ts`. Изменение правил начинается там, а не здесь.
 */
export const EDITORIAL_TRANSITIONS: Record<
  EditorialQuizStatus,
  readonly { status: EditorialQuizStatus; label: string; primary: boolean }[]
> = {
  draft: [{ status: 'in_review', label: 'Отправить на проверку', primary: true }],
  in_review: [
    { status: 'ready', label: 'Отметить готовым', primary: true },
    { status: 'draft', label: 'Вернуть в черновик', primary: false },
  ],
  ready: [{ status: 'in_review', label: 'Вернуть на проверку', primary: false }],
};

/** Колонки `adaptation_logs.changed_field` → подпись для журнала. */
export const ADAPTATION_FIELD_LABELS: Record<string, string> = {
  preferred_difficulty: 'Предпочтительная сложность',
  max_question_length: 'Максимальная длина вопроса',
  tone_style: 'Тон',
  custom_instruction: 'Дополнительная инструкция',
};

/** Откуда взялось изменение профиля: ручная правка или вывод из правок текста. */
export const LOG_REASON_LABELS: Record<string, string> = {
  manual: 'Вручную',
  auto: 'Авто',
};
