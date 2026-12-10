import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { Button, buttonClass } from '../../../components/ui/Button';
import { Notice } from '../../../components/ui/Notice';
import { useRetryQuiz } from '../../../hooks';
import type { Quiz } from '../../../types/models';
import { QUIZ_FORMAT_LABELS, STAGE_LABELS } from '../lib/labels';

interface RunInterventionProps {
  quiz: Quiz;
  /** Регион связан с ячейкой сбоя через aria-controls. */
  id: string;
}

/**
 * Разбор одного этапа: сохранённая ошибка и повтор именно этого подэтапа.
 * Мутация живёт здесь, поэтому в ведомости не бывает двух ожидающих кнопок.
 */
export const RunIntervention: FC<RunInterventionProps> = ({ quiz, id }) => {
  const retry = useRetryQuiz(quiz.id);
  const isFailed = quiz.status === 'error' && quiz.failedStage !== null;

  return (
    <section
      id={id}
      aria-label="Разбор этапа"
      className="mt-4 border border-line-strong bg-surface px-4 py-4 shadow-sheet"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="text-[13px] font-semibold leading-none">
          {QUIZ_FORMAT_LABELS[quiz.format].title}
        </h2>
        {quiz.failedStage ? (
          <p className="text-[13px] leading-none text-alert">
            {`Сбой на этапе: ${STAGE_LABELS[quiz.failedStage].full}`}
          </p>
        ) : quiz.generationStage ? (
          <p className="text-[13px] leading-none text-ink/60">
            {`Текущий этап: ${STAGE_LABELS[quiz.generationStage].full}`}
          </p>
        ) : null}
      </div>

      {quiz.errorMessage ? (
        <p className="mt-3 whitespace-pre-wrap break-words bg-well px-3 py-2.5 text-[13px] leading-relaxed">
          {quiz.errorMessage}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {isFailed ? (
          <Button variant="primary" isLoading={retry.isPending} onClick={() => retry.mutate()}>
            Повторить этап
          </Button>
        ) : null}

        {quiz.status !== 'error' ? (
          <Link to={paths.studio.quiz(quiz.id)} className={buttonClass('quiet', 'md')}>
            Открыть опросник
          </Link>
        ) : null}
      </div>

      {retry.error ? (
        <Notice tone="alert" className="mt-3">
          Повтор не выполнен: {toApiError(retry.error).message}
        </Notice>
      ) : null}
    </section>
  );
};
