import type { FC } from 'react';
import { useEffect, useRef } from 'react';
import type { AnswerFeedbackDto, AttemptQuestionDto } from '@quiz-factory/shared';
import { ArrowRight } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { Notice } from '../../../components/ui/Notice';
import { DIFFICULTY_LABELS } from '../../../lib/quiz-labels';
import { cn } from '../../../lib/cn';
import type { QuizMechanic } from '../../../types/models';

interface VerdictPanelProps {
  mechanic: QuizMechanic;
  question: AttemptQuestionDto | null;
  feedback: AnswerFeedbackDto | null;
  /** Серия до текущего ответа — показывается как «2 → 0». */
  previousStreak: number;
  selected: number | null;
  isSubmitting: boolean;
  error: string | null;
  onAnswer: () => void;
  onNext: () => void;
}

const PRIMARY_CLASS =
  'h-[46px] border-deep bg-deep text-paper hover:bg-yale disabled:border-line-strong disabled:bg-transparent disabled:text-ink/45';

/**
 * Плашка ответа: до отправки — только действие, после — вердикт, объяснение и
 * изменение сложности/серии. Текст объяснения приходит из вопроса, интерфейс
 * ничего не досочиняет.
 */
export const VerdictPanel: FC<VerdictPanelProps> = ({
  mechanic,
  question,
  feedback,
  previousStreak,
  selected,
  isSubmitting,
  error,
  onAnswer,
  onNext,
}) => {
  const verdictRef = useRef<HTMLParagraphElement>(null);
  const isPersonality = mechanic === 'personality_match';

  useEffect(() => {
    if (feedback) verdictRef.current?.focus();
  }, [feedback]);

  if (!feedback) {
    return (
      <div className="mt-4 border-t border-line pt-4">
        {error ? (
          <Notice tone="alert" className="mb-3">
            {error}
          </Notice>
        ) : null}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onAnswer}
            disabled={selected === null || isSubmitting}
            className={buttonClass('quiet', 'md', `${PRIMARY_CLASS} px-5`)}
          >
            {isSubmitting ? 'Отправляем…' : 'Ответить'}
          </button>
        </div>
      </div>
    );
  }

  const correctText =
    feedback.correctOption !== null && question
      ? (question.options[feedback.correctOption] ?? null)
      : null;
  const verdict =
    feedback.isCorrect === null ? 'Ответ принят' : feedback.isCorrect ? 'Верно' : 'Неверно';
  const tone =
    feedback.isCorrect === false ? 'alert' : feedback.isCorrect === true ? 'deep' : 'ink';
  const nextDifficulty = feedback.nextQuestion?.difficulty ?? null;
  const showShiftRows = !isPersonality;

  return (
    <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-[minmax(0,1fr)_268px] lg:gap-9 lg:pt-5">
      <div>
        <p
          ref={verdictRef}
          tabIndex={-1}
          aria-live="polite"
          className={cn(
            'flex items-center gap-2.5 font-display text-[28px] leading-none outline-none lg:text-[34px]',
            tone === 'alert' ? 'text-alert' : tone === 'deep' ? 'text-deep' : 'text-ink',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'h-2.5 w-2.5 shrink-0',
              tone === 'alert' ? 'bg-alert' : tone === 'deep' ? 'bg-deep' : 'bg-ink/40',
            )}
          />
          {verdict}
        </p>

        {!isPersonality && correctText ? (
          <p className="mt-2.5 flex flex-wrap items-baseline gap-2 text-[13px] leading-relaxed lg:text-[13.5px]">
            <span className="text-ink/60">Правильный ответ</span>
            <span className="font-semibold">{correctText}</span>
          </p>
        ) : null}

        {feedback.explanation ? (
          <p className="mt-3 max-w-[68ch] text-[14px] leading-relaxed text-ink/80 lg:text-[15px]">
            {feedback.explanation}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3.5">
        {showShiftRows && nextDifficulty && question ? (
          <div>
            <span className="block text-[11.5px] leading-none text-ink/60">Сложность</span>
            <p className="mt-1 flex items-center gap-2 text-[14px] leading-none">
              <span>{DIFFICULTY_LABELS[question.difficulty]}</span>
              <ArrowRight size={13} strokeWidth={1.5} aria-hidden className="text-ink/45" />
              <span className="font-semibold">{DIFFICULTY_LABELS[nextDifficulty]}</span>
            </p>
          </div>
        ) : null}

        {showShiftRows ? (
          <div>
            <span className="block text-[11.5px] leading-none text-ink/60">Серия правильных</span>
            <p className="mt-1 flex items-center gap-2 font-mono text-[14px] leading-none tabular-nums">
              <span>{previousStreak}</span>
              <ArrowRight size={13} strokeWidth={1.5} aria-hidden className="text-ink/45" />
              <span className="font-semibold">{feedback.streak}</span>
            </p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onNext}
          className={buttonClass('quiet', 'md', `${PRIMARY_CLASS} mt-1 w-full`)}
        >
          {feedback.completed ? 'Посмотреть результат' : 'Следующий вопрос'}
          <ArrowRight size={15} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </div>
  );
};
