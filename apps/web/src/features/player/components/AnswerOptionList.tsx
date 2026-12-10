import type { FC } from 'react';
import type { AnswerFeedbackDto, AttemptQuestionDto } from '@quiz-factory/shared';
import { Check, X } from 'lucide-react';
import { cn } from '../../../lib/cn';

interface AnswerOptionListProps {
  question: AttemptQuestionDto;
  selected: number | null;
  feedback: AnswerFeedbackDto | null;
  disabled: boolean;
  onSelect: (optionIndex: number) => void;
}

/**
 * Варианты ответа.
 *
 * До ответа выбор подсвечивается заливкой, после ответа правильный вариант
 * получает заливку `deep`, а ошибочный выбор — контур `alert`. Состояние не
 * передаётся только цветом: есть маркер и иконка.
 */
export const AnswerOptionList: FC<AnswerOptionListProps> = ({
  question,
  selected,
  feedback,
  disabled,
  onSelect,
}) => (
  <div
    role="group"
    aria-label="Варианты ответа"
    className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2 lg:mt-5"
  >
    {question.options.map((option, index) => {
      const isSelected = selected === index;
      const isCorrect = feedback !== null && feedback.correctOption === index;
      const isWrong = feedback !== null && feedback.isCorrect === false && isSelected;

      return (
        <button
          key={`${question.id}-${index}`}
          type="button"
          disabled={disabled}
          aria-pressed={isSelected}
          onClick={() => onSelect(index)}
          className={cn(
            'flex min-h-14 items-center gap-3 border px-3.5 text-left text-[15.5px] leading-snug transition-colors lg:min-h-[70px] lg:text-[16.5px]',
            'border-line-strong bg-surface',
            isSelected && !feedback && 'border-deep bg-well',
            isCorrect && 'border-deep bg-deep text-paper',
            isWrong && 'border-2 border-alert px-3',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'h-3 w-3 shrink-0 border border-line-strong',
              isSelected && !feedback && 'border-ink bg-ink',
              isCorrect && 'border-paper bg-paper',
              isWrong && 'border-alert bg-alert',
            )}
          />
          <span className="min-w-0 flex-1">{option}</span>
          {isCorrect ? (
            <Check size={17} strokeWidth={1.5} aria-hidden className="shrink-0" />
          ) : null}
          {isWrong ? (
            <X size={17} strokeWidth={1.5} aria-hidden className="shrink-0 text-alert" />
          ) : null}
        </button>
      );
    })}
  </div>
);
