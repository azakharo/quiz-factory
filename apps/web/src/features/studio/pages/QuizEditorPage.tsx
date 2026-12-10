import { useCallback, useEffect, useState, type FC } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { buttonClass } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { Toolbar } from '../../../components/ui/Toolbar';
import { useQuiz, useQuizQuestions, useTopic, useTopicMaterials } from '../../../hooks';
import { QuestionEvidence } from '../components/QuestionEvidence';
import { QuestionForm } from '../components/QuestionForm';
import { QuestionQueue } from '../components/QuestionQueue';
import { QuizEditorSkeleton } from '../components/QuizEditorSkeleton';
import { QuizLifecycleBar } from '../components/QuizLifecycleBar';
import { QUIZ_FORMAT_LABELS, QUIZ_MECHANIC_LABELS } from '../lib/labels';

/**
 * `/studio/quizzes/:quizId` — редактор вопросов (PRD §4.4–4.5).
 *
 * Слева очередь вопросов, в центре форма выбранного вопроса, справа его
 * основание. Кнопки сохранения и подтверждения разделены: сервер сам помечает
 * вопрос подтверждённым при любой правке, поэтому это правило сказано один раз.
 */
export const QuizEditorPage: FC = () => {
  const { quizId } = useParams<{ quizId: string }>();

  const quizQuery = useQuiz(quizId);
  const quiz = quizQuery.data;
  const questionsQuery = useQuizQuestions(quizId, quiz?.status === 'generating');
  const topicQuery = useTopic(quiz?.topicId);
  const materialsQuery = useTopicMaterials(quiz?.topicId);

  const questions = questionsQuery.data ?? [];
  const materials = materialsQuery.data ?? [];

  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [dirtyQuestionId, setDirtyQuestionId] = useState<string | null>(null);
  const [pendingQuestionId, setPendingQuestionId] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState(0);

  useEffect(() => {
    setSelectedQuestionId((current) =>
      current && questions.some((question) => question.id === current)
        ? current
        : (questions[0]?.id ?? null),
    );
  }, [questions]);

  const handleDirtyChange = useCallback(
    (dirty: boolean) => {
      setDirtyQuestionId(dirty ? selectedQuestionId : null);
    },
    [selectedQuestionId],
  );

  const requestQuestion = (nextId: string) => {
    if (nextId === selectedQuestionId) return;
    if (dirtyQuestionId === selectedQuestionId) {
      setPendingQuestionId(nextId);
      return;
    }
    setSelectedQuestionId(nextId);
  };

  const discardAndSwitch = () => {
    setResetToken((token) => token + 1);
    if (pendingQuestionId) setSelectedQuestionId(pendingQuestionId);
    setPendingQuestionId(null);
    setDirtyQuestionId(null);
  };

  if (!quizId) {
    return (
      <ErrorState
        title="Опросник не выбран"
        message="Адрес страницы не содержит идентификатор опросника."
        onRetry={() => undefined}
        retryLabel="Обновить"
      />
    );
  }

  const quizError = quizQuery.error ? toApiError(quizQuery.error) : null;
  const notFound = quizError?.status === 404;
  const selectedQuestion =
    questions.find((question) => question.id === selectedQuestionId) ?? null;
  const selectedMaterial = selectedQuestion?.sourceMaterialId
    ? (materials.find((material) => material.id === selectedQuestion.sourceMaterialId) ?? null)
    : null;

  const verifiedCount = questions.filter((question) => question.isVerified).length;
  const isGenerating = quiz?.status === 'generating';

  return (
    <>
      <PageHeading
        back={
          quiz
            ? { label: 'К генерации', to: paths.studio.topicQuizzes(quiz.topicId) }
            : { label: 'К темам', to: paths.studio.topics }
        }
        title="Редактор опросника"
        description="Вопросы с источником, цитатой-основанием и защитой подтверждённых фактов от перезаписи."
        aside={
          quiz ? (
            <div className="flex flex-col items-start gap-1.5 md:items-end">
              <span className="text-[13px] leading-none text-ink/60">
                {QUIZ_MECHANIC_LABELS[quiz.mechanic]}
              </span>
              <span className="text-[13px] font-semibold leading-none">
                {QUIZ_FORMAT_LABELS[quiz.format].title}
              </span>
            </div>
          ) : undefined
        }
      />

      <div className="mt-6">
        <Toolbar
          meta={
            topicQuery.data ? (
              <span className="line-clamp-1 font-semibold text-ink">{topicQuery.data.title}</span>
            ) : (
              'Вопросы и источники'
            )
          }
        >
          {quiz ? (
            <QuizLifecycleBar
              quiz={quiz}
              verifiedCount={verifiedCount}
              totalCount={questions.length}
            />
          ) : null}
        </Toolbar>
      </div>

      {quizQuery.isPending || (questionsQuery.isPending && !quizQuery.isError) ? (
        <QuizEditorSkeleton />
      ) : null}

      {quizError && !notFound ? (
        <ErrorState
          className="mt-6"
          title="Не удалось загрузить опросник"
          message={quizError.message}
          onRetry={() => void quizQuery.refetch()}
          isRetrying={quizQuery.isFetching}
        />
      ) : null}

      {notFound ? (
        <EmptyState
          className="mt-6"
          title="Опросник не найден"
          description="Запись могла быть удалена вместе с темой. Вернитесь к списку тем."
          action={
            <Link to={paths.studio.topics} className={buttonClass('quiet', 'sm')}>
              К темам
            </Link>
          }
        />
      ) : null}

      {isGenerating ? (
        <Notice tone="info" className="mt-6">
          Опросник перегенерируется: подтверждённые вопросы сохранятся, остальные будут заменены.
          Редактор откроется после завершения.
        </Notice>
      ) : null}

      {questionsQuery.isError && questions.length === 0 ? (
        <ErrorState
          className="mt-6"
          title="Не удалось загрузить вопросы"
          message={toApiError(questionsQuery.error).message}
          onRetry={() => void questionsQuery.refetch()}
          isRetrying={questionsQuery.isFetching}
        />
      ) : null}

      {!questionsQuery.isPending && !questionsQuery.isError && questions.length === 0 && !isGenerating ? (
        <EmptyState
          className="mt-6"
          title="Вопросов ещё нет"
          description="Перегенерируйте опросник: подтверждённых вопросов нет, поэтому набор будет создан заново."
          action={
            quiz ? (
              <Link to={paths.studio.topicQuizzes(quiz.topicId)} className={buttonClass('quiet', 'sm')}>
                К генерации
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {questions.length > 0 && !isGenerating ? (
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[200px_minmax(0,1fr)]">
          <QuestionQueue
            questions={questions}
            selectedQuestionId={selectedQuestionId}
            onSelect={requestQuestion}
            className="xl:sticky xl:top-8 xl:max-h-[calc(100dvh-4rem)] xl:self-start xl:overflow-y-auto"
          />

          <div className="min-w-0">
            <div className="grid min-w-0 grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_288px]">
              <div className="min-w-0">
                {selectedQuestion && quiz ? (
                  <QuestionForm
                    key={`${selectedQuestion.id}:${resetToken}`}
                    question={selectedQuestion}
                    mechanic={quiz.mechanic}
                    onDirtyChange={handleDirtyChange}
                  />
                ) : null}
              </div>

              <div className="min-w-0">
                {selectedQuestion ? (
                  <QuestionEvidence question={selectedQuestion} material={selectedMaterial} />
                ) : null}
              </div>
            </div>

            {questionsQuery.isError ? (
              <Notice tone="alert" className="mt-4">
                Список вопросов не обновился: {toApiError(questionsQuery.error).message}
              </Notice>
            ) : null}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingQuestionId !== null}
        title="Несохранённые правки"
        confirmLabel="Отменить правки"
        cancelLabel="Остаться"
        tone="danger"
        onCancel={() => setPendingQuestionId(null)}
        onConfirm={discardAndSwitch}
      >
        В текущем вопросе есть несохранённые изменения. При переходе к другому вопросу они будут
        потеряны.
      </ConfirmDialog>
    </>
  );
};
