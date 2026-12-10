import { useState, type FC } from 'react';
import { RotateCcw } from 'lucide-react';
import { toApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Notice } from '../../../components/ui/Notice';
import { StatusMark, type StatusTone } from '../../../components/ui/StatusMark';
import { useRegenerateQuiz, useUpdateQuizStatus } from '../../../hooks';
import type { Quiz, QuizStatus } from '../../../types/models';
import { EDITORIAL_TRANSITIONS, QUIZ_STATUS_LABELS } from '../lib/labels';

const STATUS_TONES: Record<QuizStatus, StatusTone> = {
  generating: 'accent',
  error: 'alert',
  draft: 'muted',
  in_review: 'muted',
  ready: 'muted',
};

interface QuizLifecycleBarProps {
  quiz: Quiz;
  verifiedCount: number;
  totalCount: number;
}

/**
 * Жизненный цикл опросника и перегенерация.
 *
 * Показываются только переходы, разрешённые backend-таблицей: черновик →
 * проверка → готовность и обратно. Перегенерация спрашивает подтверждение,
 * потому что заменяет неподтверждённые вопросы.
 */
export const QuizLifecycleBar: FC<QuizLifecycleBarProps> = ({
  quiz,
  verifiedCount,
  totalCount,
}) => {
  const updateStatus = useUpdateQuizStatus(quiz.id);
  const regenerate = useRegenerateQuiz(quiz.id);

  const [confirmOpen, setConfirmOpen] = useState(false);

  const editorial = quiz.status !== 'generating' && quiz.status !== 'error';
  const transitions =
    quiz.status === 'draft' || quiz.status === 'in_review' || quiz.status === 'ready'
      ? EDITORIAL_TRANSITIONS[quiz.status]
      : [];
  const errorMessage = updateStatus.error
    ? toApiError(updateStatus.error).message
    : regenerate.error
      ? toApiError(regenerate.error).message
      : undefined;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusMark tone={STATUS_TONES[quiz.status]}>{QUIZ_STATUS_LABELS[quiz.status]}</StatusMark>

        {transitions.map((transition) => (
          <Button
            key={transition.status}
            size="sm"
            variant={transition.primary ? 'primary' : 'quiet'}
            isLoading={updateStatus.isPending && updateStatus.variables === transition.status}
            onClick={() => updateStatus.mutate(transition.status)}
          >
            {transition.label}
          </Button>
        ))}

        {!editorial ? (
          <span className="text-[13px] leading-snug text-ink/60">
            {quiz.status === 'generating'
              ? 'Смена статуса недоступна во время генерации'
              : 'Сначала повторите упавший этап в ведомости генерации'}
          </span>
        ) : null}

        <Button
          size="sm"
          variant="ghost"
          icon={RotateCcw}
          disabled={quiz.status === 'generating'}
          onClick={() => setConfirmOpen(true)}
        >
          Перегенерировать
        </Button>
      </div>

      {errorMessage ? <Notice tone="alert">{errorMessage}</Notice> : null}

      <ConfirmDialog
        open={confirmOpen}
        title="Перегенерация опросника"
        confirmLabel="Запустить перегенерацию"
        isPending={regenerate.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          regenerate.mutate(undefined, { onSuccess: () => setConfirmOpen(false) });
        }}
      >
        <p>
          {`Подтверждённых вопросов: ${verifiedCount} из ${totalCount} — они сохранятся.`}
        </p>
        <p className="mt-2">Неподтверждённые вопросы будут заменены новыми.</p>
      </ConfirmDialog>
    </div>
  );
};
