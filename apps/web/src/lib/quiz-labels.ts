import type { Difficulty, QuizFormat, QuizMechanic } from '../types/models';

/**
 * Словарь продукта: форматы, механики и сложность (Этап 11).
 *
 * Пять форматов и три механики одинаково называются в студии и плеере,
 * поэтому словарь живёт в `lib`, а не в feature-папке. Студия реэкспортирует
 * его из `features/studio/lib/labels.ts`.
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

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Лёгкий',
  medium: 'Средний',
  hard: 'Сложный',
};

export const DIFFICULTY_VALUES: readonly Difficulty[] = ['easy', 'medium', 'hard'] as const;

/** Порядок форматов в плеере: один опросник каждого формата на тему. */
export const QUIZ_FORMAT_ORDER: readonly QuizFormat[] = [
  'fact_quiz',
  'visual_guess',
  'true_false',
  'deep_lore',
  'archetype_test',
] as const;
