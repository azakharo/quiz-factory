import type { FC } from 'react';
import type { Quiz } from '../../../types/models';
import { STAGE_LABELS, STAGE_ORDER } from '../lib/labels';
import { QuizRunRow } from './QuizRunRow';

interface GenerationMatrixProps {
  quizzes: readonly Quiz[];
  selectedQuizId: string | null;
  interventionId: string;
  onSelectStage: (quizId: string) => void;
}

/**
 * Матрица пяти опросников по четырём подэтапам. Это сама производственная
 * ведомость, а не карточки с прогресс-барами: видно, где именно встала работа.
 */
export const GenerationMatrix: FC<GenerationMatrixProps> = ({
  quizzes,
  selectedQuizId,
  interventionId,
  onSelectStage,
}) => (
  <div className="border-t border-line-strong">
    <div
      aria-hidden
      className="hidden h-9 grid-cols-[240px_repeat(4,minmax(0,1fr))_190px] items-center gap-4 border-b border-line-strong text-[13px] font-semibold text-ink/60 md:grid"
    >
      <span>Опросник</span>
      {STAGE_ORDER.map((stage) => (
        <span key={stage} className="whitespace-nowrap pl-2">
          {STAGE_LABELS[stage].short}
        </span>
      ))}
    </div>

    <ol aria-label="Опросники темы">
      {quizzes.map((quiz) => (
        <QuizRunRow
          key={quiz.id}
          quiz={quiz}
          selected={quiz.id === selectedQuizId}
          interventionId={interventionId}
          onSelectStage={onSelectStage}
        />
      ))}
    </ol>
  </div>
);
