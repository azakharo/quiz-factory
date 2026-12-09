/**
 * Сценарии редактирования и верификации вопросов (Этап 6, ADR §3.3, PRD §4.5).
 *
 * Любая правка редактора помечает вопрос `is_verified=true`, чтобы защитить
 * его от перезаписи при перегенерации опросника.
 */

import type { Difficulty, Question, QuizMechanic } from '../../db/schema.js';
import type { QuestionUpdatePatch, QuestionsRepository } from './repository.js';

/** Уведомление о правке текста вопроса — вход авто-адаптации редактора (Этап 8). */
export interface QuestionEditListener {
  onQuestionEdited(input: { oldText: string; newText: string }): Promise<void>;
}

/** Опциональные зависимости сервиса (DI). */
export interface QuestionsServiceDeps {
  /** Хук авто-адаптации: вызывается после правки текста (ошибки не ломают правку). */
  onQuestionEdited?: QuestionEditListener;
}

/** Поля, которые редактор может изменить через `PATCH /questions/:id`. */
export interface QuestionUpdateInput {
  text?: string;
  options?: string[];
  correctOption?: number | null;
  explanation?: string | null;
  mediaUrl?: string | null;
  difficulty?: Difficulty;
}

export type UpdateQuestionResult =
  | { kind: 'ok'; question: Question }
  | { kind: 'not_found' }
  | { kind: 'invalid'; message: string };

export type VerifyQuestionResult = { kind: 'ok'; question: Question } | { kind: 'not_found' };

export interface QuestionsService {
  updateQuestion(id: string, input: QuestionUpdateInput): Promise<UpdateQuestionResult>;
  verifyQuestion(id: string): Promise<VerifyQuestionResult>;
}

/** Создаёт сервис вопросов поверх абстрактного репозитория (DI для тестов). */
export function createQuestionsService(
  repo: QuestionsRepository,
  deps: QuestionsServiceDeps = {},
): QuestionsService {
  return {
    async updateQuestion(id, input) {
      const patch = toPatch(input);
      if (!patch) {
        return { kind: 'invalid', message: 'No fields to update' };
      }

      const found = await repo.getQuestionWithMechanic(id);
      if (!found) return { kind: 'not_found' };

      const { question, mechanic } = found;
      const options = patch.options ?? (question.options as string[]);
      const correctOption =
        patch.correctOption !== undefined ? patch.correctOption : question.correctOption;

      const validationError = validateAnswerShape(
        mechanic,
        options,
        correctOption,
        patch.options,
        question.archetypeWeights,
      );
      if (validationError) {
        return { kind: 'invalid', message: validationError };
      }

      const updated = await repo.updateQuestion(id, { ...patch, isVerified: true });
      if (!updated) return { kind: 'not_found' };

      // Авто-адаптация редактора: сокращение вопроса может снизить
      // max_question_length (Этап 8). Сбой хука не должен ломать правку.
      const nextText = patch.text;
      if (deps.onQuestionEdited && nextText !== undefined && nextText !== question.text) {
        try {
          await deps.onQuestionEdited.onQuestionEdited({
            oldText: question.text,
            newText: nextText,
          });
        } catch {
          // Журнал/профиль адаптации — вторичная побочная логика.
        }
      }

      return { kind: 'ok', question: updated };
    },

    async verifyQuestion(id) {
      const updated = await repo.verifyQuestion(id);
      if (!updated) return { kind: 'not_found' };
      return { kind: 'ok', question: updated };
    },
  };
}

/** Убирает undefined-поля из тела запроса; пустой патч → null. */
function toPatch(input: QuestionUpdateInput): QuestionUpdatePatch | null {
  const patch: QuestionUpdatePatch = {};
  if (input.text !== undefined) patch.text = input.text;
  if (input.options !== undefined) patch.options = input.options;
  if (input.correctOption !== undefined) patch.correctOption = input.correctOption;
  if (input.explanation !== undefined) patch.explanation = input.explanation;
  if (input.mediaUrl !== undefined) patch.mediaUrl = input.mediaUrl;
  if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Проверяет согласованность вариантов и правильного ответа:
 *   - `personality_match` не имеет правильного ответа (`correctOption=null`);
 *   - для выборной механики `correctOption` обязателен и указывает в диапазон;
 *   - при изменении числа вариантов у архетип-вопроса веса должны совпадать.
 */
function validateAnswerShape(
  mechanic: QuizMechanic,
  options: string[],
  correctOption: number | null,
  nextOptions: string[] | undefined,
  existingWeights: unknown,
): string | null {
  if (mechanic === 'personality_match') {
    if (correctOption !== null) {
      return 'personality_match questions do not have a correct option';
    }
    if (
      nextOptions &&
      Array.isArray(existingWeights) &&
      existingWeights.length !== nextOptions.length
    ) {
      return 'options count must match the number of archetype weight sets';
    }
    return null;
  }

  if (correctOption === null) {
    return 'correctOption is required for single choice questions';
  }
  if (correctOption < 0 || correctOption >= options.length) {
    return 'correctOption is out of range';
  }
  return null;
}
