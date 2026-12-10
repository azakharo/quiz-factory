import { useMemo, type FC } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { buttonClass } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { usePlayerHistory, usePlayerResult } from '../../../hooks';
import { latestByQuiz } from '../../../lib/player-history';
import { AnswerBreakdown } from '../components/AnswerBreakdown';
import { ResultBoard } from '../components/ResultBoard';
import { ResultSkeleton } from '../components/ResultSkeleton';
import { TopicQuizStrip } from '../components/TopicQuizStrip';
import { buildBreakdown } from '../lib/breakdown';

/**
 * `/play/attempts/:attemptId` — результат прохождения (PRD §4.3).
 *
 * Один запрос отдаёт попытку, опросник, тему, вопросы для разбора и соседние
 * опросники темы. Незавершённая попытка возвращает `409`, поэтому правильные
 * ответы не раскрываются раньше времени.
 */
export const AttemptResultPage: FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const resultQuery = usePlayerResult(attemptId);

  const history = usePlayerHistory();
  const progressByQuiz = useMemo(() => latestByQuiz(history), [history]);

  const review = resultQuery.data;
  const error = resultQuery.error ? toApiError(resultQuery.error) : null;

  const rows = review ? buildBreakdown(review.attempt, review.questions) : [];

  const currentProgress = review?.attempt.result
    ? review.attempt.result.type === 'score'
      ? `${review.attempt.result.percentage}%`
      : review.attempt.result.archetype
    : null;

  const backAction = (
    <Link to={paths.player.quizzes} className={buttonClass('quiet', 'sm')}>
      К опросникам
    </Link>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link
          to={paths.player.quizzes}
          className="inline-flex items-center gap-1.5 text-[13px] leading-none text-ink/60 transition-colors hover:text-ink"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden />К опросникам
        </Link>

        {review ? (
          <button
            type="button"
            onClick={() => navigate(paths.player.quiz(review.quiz.id))}
            className={buttonClass(
              'quiet',
              'md',
              'h-[42px] border-deep bg-deep px-4 text-paper hover:bg-yale',
            )}
          >
            <RotateCcw size={15} strokeWidth={1.5} aria-hidden />
            Пройти ещё раз
          </button>
        ) : null}
      </div>

      {resultQuery.isPending ? <ResultSkeleton /> : null}

      {error && error.status === 409 ? (
        <EmptyState
          className="mt-5"
          title="Прохождение не завершено"
          description="Результат и разбор появятся после последнего вопроса."
          action={backAction}
        />
      ) : null}

      {error && error.status === 404 ? (
        <EmptyState
          className="mt-5"
          title="Результат не найден"
          description="Ссылка устарела или попытка больше не существует."
          action={backAction}
        />
      ) : null}

      {error && error.status !== 409 && error.status !== 404 ? (
        <ErrorState
          className="mt-5"
          title="Не удалось загрузить результат"
          message={error.message}
          onRetry={() => void resultQuery.refetch()}
          isRetrying={resultQuery.isFetching}
        />
      ) : null}

      {review ? (
        <>
          <ResultBoard review={review} />
          <AnswerBreakdown rows={rows} mechanic={review.quiz.mechanic} />
          <TopicQuizStrip
            quizzes={review.relatedQuizzes}
            currentQuizId={review.quiz.id}
            currentProgress={currentProgress}
            progressByQuiz={progressByQuiz}
            onPlay={(quizId) => navigate(paths.player.quiz(quizId))}
          />
        </>
      ) : null}
    </>
  );
};
