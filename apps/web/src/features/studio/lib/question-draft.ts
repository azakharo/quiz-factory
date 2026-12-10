import type { UpdateQuestionInput } from '@quiz-factory/shared';
import type { Question, QuizMechanic } from '../../../types/models';

/**
 * Черновик вопроса для inline-редактирования.
 *
 * Отличается от модели только тем, что пустые значения представлены пустой
 * строкой: контроли ввода не умеют работать с `null`. Преобразование обратно
 * в `null` делает `diffDraft`, поэтому на сервер не уходит ничего лишнего.
 */
export interface QuestionDraft {
  text: string;
  options: string[];
  correctOption: number | null;
  explanation: string;
  mediaUrl: string;
}

export interface QuestionDraftErrors {
  text?: string;
  options?: string;
  correctOption?: string;
  mediaUrl?: string;
}

export function toDraft(question: Question): QuestionDraft {
  return {
    text: question.text,
    options: [...question.options],
    correctOption: question.correctOption,
    explanation: question.explanation ?? '',
    mediaUrl: question.mediaUrl ?? '',
  };
}

const URL_PATTERN = /^https?:\/\//i;

export function validateDraft(
  mechanic: QuizMechanic,
  draft: QuestionDraft,
): QuestionDraftErrors {
  const errors: QuestionDraftErrors = {};
  const options = draft.options.map((option) => option.trim());

  if (draft.text.trim().length === 0) {
    errors.text = 'Текст вопроса не может быть пустым';
  }

  if (options.length < 2) {
    errors.options = 'Нужно не меньше двух вариантов';
  } else if (options.some((option) => option.length === 0)) {
    errors.options = 'Вариант не может быть пустым';
  }

  if (mechanic !== 'personality_match') {
    if (draft.correctOption === null) {
      errors.correctOption = 'Выберите правильный вариант';
    } else if (draft.correctOption < 0 || draft.correctOption >= options.length) {
      errors.correctOption = 'Правильный вариант вне списка';
    }
  }

  const mediaUrl = draft.mediaUrl.trim();
  if (mediaUrl.length > 0 && !URL_PATTERN.test(mediaUrl)) {
    errors.mediaUrl = 'Нужен адрес, начинающийся с http:// или https://';
  }

  return errors;
}

export function hasErrors(errors: QuestionDraftErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * Тело `PATCH /questions/:id` только из изменённых полей.
 *
 * `null` возвращается, если менять нечего: кнопка сохранения остаётся
 * неактивной, а пустой патч не отправляется (сервер его отклонит).
 */
export function diffDraft(
  question: Question,
  draft: QuestionDraft,
  mechanic: QuizMechanic,
): UpdateQuestionInput | null {
  const input: UpdateQuestionInput = {};

  const text = draft.text.trim();
  if (text !== question.text) input.text = text;

  const options = draft.options.map((option) => option.trim());
  const optionsChanged =
    options.length !== question.options.length ||
    options.some((option, index) => option !== question.options[index]);
  if (optionsChanged) input.options = options;

  const correctOption = mechanic === 'personality_match' ? null : draft.correctOption;
  if (correctOption !== question.correctOption) input.correctOption = correctOption;

  const explanation = draft.explanation.trim();
  const nextExplanation = explanation.length > 0 ? explanation : null;
  if (nextExplanation !== question.explanation) input.explanation = nextExplanation;

  const mediaUrl = draft.mediaUrl.trim();
  const nextMediaUrl = mediaUrl.length > 0 ? mediaUrl : null;
  if (nextMediaUrl !== question.mediaUrl) input.mediaUrl = nextMediaUrl;

  return Object.keys(input).length > 0 ? input : null;
}

export function isDraftDirty(
  question: Question,
  draft: QuestionDraft,
  mechanic: QuizMechanic,
): boolean {
  return diffDraft(question, draft, mechanic) !== null;
}
