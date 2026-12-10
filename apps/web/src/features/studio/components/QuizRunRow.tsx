import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { StatusMark, type StatusTone } from '../../../components/ui/StatusMark';
import { cn } from '../../../lib/cn';
import type { Quiz, QuizStatus } from '../../../types/models';
import { QUIZ_FORMAT_LABELS, QUIZ_MECHANIC_LABELS, QUIZ_STATUS_LABELS, STAGE_ORDER } from '../lib/labels';
import { getStageCellStates, isQuizOpenable, type StageCellState } from '../lib/stage-state';
import { StageCell } from './StageCell';

const STATUS_TONES: Record<QuizStatus, StatusTone> = {
  generating: 'accent',
  error: 'alert',
  draft: 'muted',
  in_review: 'muted',
  ready: 'muted',
};

interface QuizRunRowProps {
  quiz: Quiz;
  selected: boolean;
  /** id региона разбора этапа — на него ссылается ячейка сбоя. */
  interventionId: string;
  onSelectStage: (quizId: string) => void;
}

/**
 * Одна строка производственной ведомости: формат, четыре подэтапа и результат.
 * Порядок строк не меняется при поллинге — цель повтора не уезжает из-под курсора.
 */
export const QuizRunRow: FC<QuizRunRowProps> = ({
  quiz,
  selected,
  interventionId,
  onSelectStage,
}) => {
  const states: StageCellState[] = getStageCellStates(quiz);
  const format = QUIZ_FORMAT_LABELS[quiz.format];
  const openable = isQuizOpenable(quiz.status);

  return (
    <li
      className={cn(
        'grid grid-cols-1 gap-3 border-t border-line py-4 transition-colors md:h-24 md:grid-cols-[240px_repeat(4,minmax(0,1fr))_190px] md:items-center md:gap-4 md:py-0',
        selected ? 'bg-well/60' : undefined,
      )}
    >
      <div className="min-w-0">
        <p className="text-[14px] font-semibold leading-snug">{format.title}</p>
        <p className="mt-1 text-[13px] leading-snug text-ink/60">
          {QUIZ_MECHANIC_LABELS[quiz.mechanic]}
        </p>
        <StatusMark tone={STATUS_TONES[quiz.status]} className="mt-1.5">
          {QUIZ_STATUS_LABELS[quiz.status]}
        </StatusMark>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1 md:contents">
        {STAGE_ORDER.map((stage, index) => {
          const state = states[index] ?? 'pending';
          return (
            <StageCell
              key={stage}
              stage={stage}
              state={state}
              interactive={state === 'failed'}
              expanded={selected}
              controls={interventionId}
              onSelect={() => onSelectStage(quiz.id)}
            />
          );
        })}
      </div>

      <div className="md:justify-self-end md:text-right">
        {openable ? (
          <Link
            to={paths.studio.quiz(quiz.id)}
            className="text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
          >
            Открыть опросник
          </Link>
        ) : quiz.status === 'error' ? (
          <span className="text-[13px] leading-snug text-ink/60">
            Разбор этапа — в строке ниже
          </span>
        ) : (
          <span className="text-[13px] leading-snug text-ink/50">
            {quiz.generationStage ? 'Идёт выполнение подэтапа' : 'Ожидает запуска'}
          </span>
        )}
      </div>
    </li>
  );
};
