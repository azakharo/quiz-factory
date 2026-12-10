import { useEffect, useState, type FC } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { buttonClass } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { StatusMark } from '../../../components/ui/StatusMark';
import { Toolbar } from '../../../components/ui/Toolbar';
import { useTopic, useTopicQuizzes } from '../../../hooks';
import { GenerationMatrix } from '../components/GenerationMatrix';
import { GenerationSkeleton } from '../components/GenerationSkeleton';
import { RunIntervention } from '../components/RunIntervention';
import { isQuizOpenable } from '../lib/stage-state';

const INTERVENTION_ID = 'quiz-run-intervention';

/**
 * `/studio/topics/:topicId/quizzes` — производственная ведомость пяти
 * опросников (ADR §3.2).
 *
 * Строки идут в постоянном порядке и обновляются поллингом; сбой показывается
 * только в своей ячейке, а разбор этапа с кнопкой повтора открывается ниже.
 */
export const TopicQuizzesPage: FC = () => {
  const { topicId } = useParams<{ topicId: string }>();
  const topicQuery = useTopic(topicId);
  const quizzesQuery = useTopicQuizzes(topicId);

  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);

  const quizzes = quizzesQuery.data ?? [];
  const isGenerating = quizzes.some((quiz) => quiz.status === 'generating');
  const openableCount = quizzes.filter((quiz) => isQuizOpenable(quiz.status)).length;

  useEffect(() => {
    setSelectedQuizId((current) => {
      if (current && quizzes.some((quiz) => quiz.id === current)) return current;
      return quizzes.find((quiz) => quiz.status === 'error')?.id ?? null;
    });
  }, [quizzes]);

  const selectedQuiz = quizzes.find((quiz) => quiz.id === selectedQuizId) ?? null;
  const topic = topicQuery.data;

  return (
    <>
      <PageHeading
        back={
          topicId
            ? { label: 'К материалам темы', to: paths.studio.topic(topicId) }
            : { label: 'К темам', to: paths.studio.topics }
        }
        title="Генерация опросников"
        description="Пять независимых фоновых задач: статус и текущий подэтап каждой. Сбой одного формата не останавливает остальные."
        aside={
          quizzes.length > 0 ? (
            <StatusMark tone={openableCount === quizzes.length ? 'accent' : 'muted'}>
              {`${openableCount} из ${quizzes.length} готовы`}
            </StatusMark>
          ) : undefined
        }
      />

      <div className="mt-6">
        <Toolbar
          meta={
            topic ? (
              <span className="line-clamp-1 font-semibold text-ink">{topic.title}</span>
            ) : (
              'Пять форматов генерации'
            )
          }
        >
          {isGenerating ? (
            <StatusMark tone="dusk" className="text-ink/70">
              <span role="status">Обновление статусов</span>
            </StatusMark>
          ) : null}
        </Toolbar>
      </div>

      <div aria-busy={quizzesQuery.isPending} className="mt-6">
        {quizzesQuery.isPending ? <GenerationSkeleton /> : null}

        {quizzesQuery.isError && quizzes.length === 0 ? (
          <ErrorState
            title="Не удалось загрузить статусы"
            message={toApiError(quizzesQuery.error).message}
            onRetry={() => void quizzesQuery.refetch()}
            isRetrying={quizzesQuery.isFetching}
          />
        ) : null}

        {quizzesQuery.isError && quizzes.length > 0 ? (
          <Notice tone="alert" className="mb-3">
            Статусы не обновились: {toApiError(quizzesQuery.error).message}
          </Notice>
        ) : null}

        {!quizzesQuery.isPending && !quizzesQuery.isError && quizzes.length === 0 ? (
          <EmptyState
            title="Опросников ещё нет"
            description="Пять опросников создаются на странице темы из собранных материалов."
            action={
              topicId ? (
                <Link to={paths.studio.topic(topicId)} className={buttonClass('quiet', 'sm')}>
                  К материалам темы
                </Link>
              ) : (
                <Link to={paths.studio.topics} className={buttonClass('quiet', 'sm')}>
                  К темам
                </Link>
              )
            }
          />
        ) : null}

        {quizzes.length > 0 ? (
          <>
            <GenerationMatrix
              quizzes={quizzes}
              selectedQuizId={selectedQuizId}
              interventionId={INTERVENTION_ID}
              onSelectStage={setSelectedQuizId}
            />
            {selectedQuiz ? (
              <RunIntervention key={selectedQuiz.id} quiz={selectedQuiz} id={INTERVENTION_ID} />
            ) : null}
          </>
        ) : null}
      </div>
    </>
  );
};
