import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { Button, buttonClass } from '../../../components/ui/Button';
import { Notice } from '../../../components/ui/Notice';
import { Skeleton } from '../../../components/ui/Skeleton';
import type { Quiz } from '../../../types/models';
import { plural } from '../lib/format';

interface LaunchQuizzesActionProps {
  /** `undefined` — набор ещё не прочитан, решение о запуске преждевременно. */
  quizzes: readonly Quiz[] | undefined;
  materialCount: number;
  topicId: string;
  isCreating: boolean;
  errorMessage?: string | undefined;
  onCreate: () => void;
}

/**
 * Запуск пяти опросников.
 *
 * `POST /topics/:id/quizzes` всегда создаёт пять новых записей, поэтому при
 * существующем наборе действие превращается в переход к нему, а не в повтор
 * запуска.
 */
export const LaunchQuizzesAction: FC<LaunchQuizzesActionProps> = ({
  quizzes,
  materialCount,
  topicId,
  isCreating,
  errorMessage,
  onCreate,
}) => {
  const hasBatch = (quizzes?.length ?? 0) > 0;
  const noMaterials = materialCount === 0;

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {quizzes === undefined ? (
          <>
            <Skeleton className="h-10 w-[190px]" />
            <span className="text-[13px] text-ink/60">Чтение состояния набора</span>
          </>
        ) : hasBatch ? (
          <>
            <Link to={paths.studio.topicQuizzes(topicId)} className={buttonClass('quiet', 'md')}>
              Открыть генерацию
            </Link>
            <span className="text-[13px] text-ink/60">
              {`${plural(quizzes.length, 'опросник', 'опросника', 'опросников')} уже созданы`}
            </span>
          </>
        ) : (
          <>
            <Button
              variant="primary"
              isLoading={isCreating}
              disabled={noMaterials}
              onClick={onCreate}
            >
              Создать 5 опросников
            </Button>
            {noMaterials ? (
              <span className="text-[13px] text-ink/60">
                Материалов нет — генерация недоступна
              </span>
            ) : null}
          </>
        )}
      </div>

      {errorMessage ? <Notice tone="alert">Запуск не выполнен: {errorMessage}</Notice> : null}
    </div>
  );
};
