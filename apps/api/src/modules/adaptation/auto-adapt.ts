/**
 * Автоматический вывод параметров адаптации из правок редактора
 * (Этап 8, ADR §3.4, PRD §4.6).
 *
 * Эвристика: если редактор сокращает вопросы короче текущего
 * `max_question_length`, считаем, что редакции нужны более короткие вопросы,
 * и снижаем лимит. Событие пишется в `adaptation_logs` с `reason="auto"`, чтобы
 * в панели адаптации было видно, «как это повлияло на систему».
 *
 * Логика вынесена в чистую функцию `inferAdaptationFromEdit` (покрыта тестами)
 * и хук `createEditorialAdaptationHook`, который вызывает сервис вопросов.
 */

import type { AdaptationProfile } from '../../db/schema.js';
import type {
  AdaptationLogInput,
  AdaptationProfileUpdatePatch,
  AdaptationRepository,
} from './repository.js';
import { serializeValue } from './service.js';

/** Нижняя граница автоматически снижаемого лимита длины вопроса. */
export const MIN_ADAPTIVE_QUESTION_LENGTH = 50;

/** Сигнал правки вопроса: старый и новый текст. */
export interface QuestionEditSignal {
  oldText: string;
  newText: string;
}

/** Результат эвристики: патч профиля + логи с `reason="auto"`. */
export interface AutoAdaptResult {
  patch: AdaptationProfileUpdatePatch;
  logs: Omit<AdaptationLogInput, 'profileId'>[];
}

/** Хук, который модуль вопросов вызывает после правки текста редактором. */
export interface EditorialAdaptationHook {
  onQuestionEdited(edit: QuestionEditSignal): Promise<void>;
}

/**
 * Чистая эвристика: сокращение длинного вопроса снижает `max_question_length`.
 *
 * Правила:
 *   - реагируем только на сокращение (`newText` короче `oldText`);
 *   - новый лимит должен быть строго меньше текущего — иначе изменений нет;
 *   - лимит не опускается ниже `MIN_ADAPTIVE_QUESTION_LENGTH`.
 */
export function inferAdaptationFromEdit(
  profile: AdaptationProfile,
  edit: QuestionEditSignal,
): AutoAdaptResult {
  const empty: AutoAdaptResult = { patch: {}, logs: [] };
  const oldLength = edit.oldText.trim().length;
  const newLength = edit.newText.trim().length;

  if (newLength >= oldLength) return empty;

  const nextMax = Math.max(MIN_ADAPTIVE_QUESTION_LENGTH, newLength);
  if (nextMax >= profile.maxQuestionLength) return empty;

  return {
    patch: { maxQuestionLength: nextMax },
    logs: [
      {
        changedField: 'max_question_length',
        oldValue: serializeValue(profile.maxQuestionLength),
        newValue: serializeValue(nextMax),
        reason: 'auto',
      },
    ],
  };
}

/**
 * Хук для сервиса вопросов: применяет эвристику к активному профилю.
 * Если активного профиля ещё нет — правка ничего не меняет (не создаём
 * профиль из побочного действия редактирования).
 */
export function createEditorialAdaptationHook(repo: AdaptationRepository): EditorialAdaptationHook {
  return {
    async onQuestionEdited(edit) {
      const profile = await repo.getActiveProfile();
      if (!profile) return;

      const { patch, logs } = inferAdaptationFromEdit(profile, edit);
      if (logs.length === 0) return;

      await repo.updateProfile(profile.id, patch);
      await repo.insertLogs(logs.map((log) => ({ ...log, profileId: profile.id })));
    },
  };
}
