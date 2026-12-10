import type { GenerationStage, QuizStatus } from '../../../types/models';
import { STAGE_ORDER } from './labels';

/**
 * Состояние ячейки матрицы генерации.
 *
 * Значения выводятся из сохранённых полей опросника (`status`,
 * `generation_stage`, `failed_stage`), а не из процентов: у пайплайна
 * четыре дискретных подэтапа, промежуточного прогресса внутри них нет.
 */
export type StageCellState = 'done' | 'active' | 'failed' | 'pending';

export interface QuizStageInput {
  status: QuizStatus;
  generationStage: GenerationStage | null;
  failedStage: GenerationStage | null;
}

export function getStageCellStates({
  status,
  generationStage,
  failedStage,
}: QuizStageInput): StageCellState[] {
  const activeIndex = generationStage ? STAGE_ORDER.indexOf(generationStage) : -1;
  const failedIndex = failedStage ? STAGE_ORDER.indexOf(failedStage) : -1;

  return STAGE_ORDER.map((_, index) => {
    if (status === 'generating') {
      if (activeIndex === -1) return 'pending';
      if (index < activeIndex) return 'done';
      if (index === activeIndex) return 'active';
      return 'pending';
    }

    if (status === 'error') {
      if (failedIndex === -1) return 'pending';
      if (index < failedIndex) return 'done';
      if (index === failedIndex) return 'failed';
      return 'pending';
    }

    return 'done';
  });
}

export function countCompletedStages(states: readonly StageCellState[]): number {
  return states.filter((state) => state === 'done').length;
}

/** Опросник можно открыть в редакторе, когда он выдан пайплайном. */
export function isQuizOpenable(status: QuizStatus): boolean {
  return status === 'draft' || status === 'in_review' || status === 'ready';
}
