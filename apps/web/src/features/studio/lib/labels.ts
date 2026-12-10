import type { EditorialQuizStatus, GenerationStage, QuizStatus } from '../../../types/models';

/**
 * Подписи студии.
 *
 * Форматы, механики и сложность — общий словарь продукта
 * (`src/lib/quiz-labels.ts`): те же слова нужны плееру. Здесь остаётся только
 * то, что относится к редактору: статусы, подэтапы и правила переходов.
 */

export {
  DIFFICULTY_LABELS,
  DIFFICULTY_VALUES,
  QUIZ_FORMAT_LABELS,
  QUIZ_MECHANIC_LABELS,
} from '../../../lib/quiz-labels';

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
