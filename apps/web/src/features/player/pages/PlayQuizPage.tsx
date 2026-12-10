import type { FC } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { buttonClass } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { useQuizPlay } from '../../../hooks';
import { QUIZ_FORMAT_LABELS } from '../../../lib/quiz-labels';
import { cn } from '../../../lib/cn';
import { AnswerOptionList } from '../components/AnswerOptionList';
import { MediaFrame } from '../components/MediaFrame';
import { PlayBoard } from '../components/PlayBoard';
import { PlaySkeleton } from '../components/PlaySkeleton';
import { VerdictPanel } from '../components/VerdictPanel';

/**
 * `/play/quizzes/:quizId` — прохождение с адаптивной сложностью (ADR §3.4).
 *
 * Право на игру проверяет сервер (`canPlay`), и он же выбирает следующий
 * вопрос; страница только показывает шаг и записывает завершённую попытку в
 * локальную историю.
 */
export const PlayQuizPage: FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const play = useQuizPlay(quizId);
  const { context, state } = play;

  const quizTitle = context ? QUIZ_FORMAT_LABELS[context.quiz.format].title : 'Прохождение';
  const questionCount = context?.questionCount ?? state.questions.length;
  // Пока показан вердикт, табло держит номер отвеченного вопроса: иначе номер
  // и сегменты «убегают» вперёд, хотя вопрос на экране ещё тот же.
  const currentIndex = state.feedback ? -1 : state.results.length;
  const questionNumber = state.feedback
    ? Math.max(state.answeredCount, 1)
    : Math.min(state.answeredCount + 1, Math.max(questionCount, 1));

  const handleNext = () => {
    if (state.completed && state.attemptId) {
      navigate(paths.player.attempt(state.attemptId));
      return;
    }
    play.next();
  };

  const canPlay = context?.canPlay === true;
  const isPreparing = canPlay && !play.startError && (!state.current || play.isStarting);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link
          to={paths.player.quizzes}
          className="inline-flex items-center gap-1.5 text-[13px] leading-none text-ink/60 transition-colors hover:text-ink"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden />К опросникам
        </Link>
        <Link
          to={paths.player.quizzes}
          className="text-[12.5px] leading-none text-ink/60 transition-colors hover:text-ink"
        >
          Выйти
        </Link>
      </div>

      {play.contextQuery.isPending ? <PlaySkeleton /> : null}

      {play.contextQuery.isError ? (
        <ErrorState
          className="mt-5"
          title="Не удалось открыть опросник"
          message={toApiError(play.contextQuery.error).message}
          onRetry={() => void play.contextQuery.refetch()}
          isRetrying={play.contextQuery.isFetching}
        />
      ) : null}

      {context && !context.canPlay ? (
        <EmptyState
          className="mt-5"
          title="Опросник недоступен"
          description="Редактор ещё не отметил его готовым. Готовые опросники собраны в каталоге плеера."
          action={
            <Link to={paths.player.quizzes} className={buttonClass('quiet', 'sm')}>
              К опросникам
            </Link>
          }
        />
      ) : null}

      {play.startError ? (
        <ErrorState
          className="mt-5"
          title="Не удалось начать прохождение"
          message={toApiError(play.startError).message}
          onRetry={play.restart}
          isRetrying={play.isStarting}
        />
      ) : null}

      {isPreparing ? <PlaySkeleton /> : null}

      {canPlay && !play.startError && state.current ? (
        <>
          <PlayBoard
            quizTitle={quizTitle}
            topicTitle={context?.topic.title ?? ''}
            questionNumber={questionNumber}
            questionCount={questionCount}
            difficulty={state.difficulty}
            score={state.score}
            answeredCount={state.answeredCount}
            results={state.results}
            currentIndex={currentIndex}
            showScore={context?.quiz.mechanic !== 'personality_match'}
          />

          <section className="mt-4 border border-line bg-surface p-4 shadow-[3px_3px_0_0_var(--color-deep)] lg:p-[22px]">
            <div
              className={cn(
                'grid gap-4',
                state.current.mediaUrl && 'lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-6',
              )}
            >
              <h1 className="font-display text-[24px] font-medium leading-[1.24] tracking-[-0.01em] lg:text-[31px]">
                {state.current.text}
              </h1>
              {state.current.mediaUrl ? (
                <MediaFrame
                  src={state.current.mediaUrl}
                  alt={`Изображение к вопросу: ${state.current.text}`}
                />
              ) : null}
            </div>

            <AnswerOptionList
              question={state.current}
              selected={state.selected}
              feedback={state.feedback}
              disabled={state.feedback !== null || play.isSubmitting}
              onSelect={play.select}
            />
          </section>

          <VerdictPanel
            mechanic={context?.quiz.mechanic ?? 'single_choice'}
            question={state.current}
            feedback={state.feedback}
            previousStreak={state.streakBefore}
            selected={state.selected}
            isSubmitting={play.isSubmitting}
            error={play.answerError}
            onAnswer={play.answer}
            onNext={handleNext}
          />
        </>
      ) : null}
    </>
  );
};
