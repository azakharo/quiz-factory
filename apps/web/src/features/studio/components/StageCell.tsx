import type { FC } from 'react';
import { cn } from '../../../lib/cn';
import type { GenerationStage } from '../../../types/models';
import { STAGE_LABELS } from '../lib/labels';
import type { StageCellState } from '../lib/stage-state';

/** Состояния подэтапа различаются формой метки, а не только цветом. */
const SQUARE_CLASSES: Record<StageCellState, string> = {
  done: 'bg-ink',
  active: 'bg-accent motion-safe:animate-pulse',
  failed: 'bg-alert ring-1 ring-alert ring-offset-2 ring-offset-paper',
  pending: 'border border-line-strong bg-transparent',
};

const STATE_LABELS: Record<StageCellState, string> = {
  done: 'Завершено',
  active: 'Выполняется',
  failed: 'Ошибка',
  pending: 'Ожидает',
};

interface StageCellProps {
  stage: GenerationStage;
  state: StageCellState;
  /** Ячейка сбоя — единственная интерактивная: она раскрывает разбор этапа. */
  interactive?: boolean;
  expanded?: boolean;
  controls?: string;
  onSelect?: (() => void) | undefined;
}

/**
 * Одна ячейка матрицы. На широком экране колонка уже названа подэтапом,
 * поэтому здесь остаётся только метка состояния; на узком подэтап подписан.
 */
export const StageCell: FC<StageCellProps> = ({
  stage,
  state,
  interactive = false,
  expanded = false,
  controls,
  onSelect,
}) => {
  const content = (
    <>
      <span aria-hidden className={cn('h-[6px] w-[6px] shrink-0', SQUARE_CLASSES[state])} />
      <span className="sr-only">{`${STAGE_LABELS[stage].full}: ${STATE_LABELS[state]}`}</span>
      <span className="text-[13px] leading-none text-ink/60 md:hidden">
        {STAGE_LABELS[stage].full}
      </span>
      {state === 'active' || state === 'failed' ? (
        <span
          className={cn(
            'text-[13px] font-semibold leading-none',
            state === 'failed' ? 'text-alert' : 'text-ink',
          )}
        >
          {STATE_LABELS[state]}
        </span>
      ) : null}
    </>
  );

  if (interactive && onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={expanded}
        aria-controls={controls}
        className={cn(
          'flex items-center gap-2 border px-2 py-1.5 text-left transition-colors',
          expanded ? 'border-alert bg-alert/5' : 'border-transparent hover:bg-well',
        )}
      >
        {content}
      </button>
    );
  }

  return <span className="flex items-center gap-2 px-2 py-1.5">{content}</span>;
};
