import type { FC } from 'react';
import { LockKeyhole } from 'lucide-react';
import { cn } from '../../../lib/cn';
import type { Question } from '../../../types/models';
import { DIFFICULTY_LABELS } from '../lib/labels';

interface QuestionQueueProps {
  questions: readonly Question[];
  selectedQuestionId: string | null;
  onSelect: (questionId: string) => void;
  className?: string;
}

/**
 * Очередь вопросов: по ней редактор идёт подряд, сверяя формулировки.
 * На узком экране очередь превращается в нативный список выбора.
 */
export const QuestionQueue: FC<QuestionQueueProps> = ({
  questions,
  selectedQuestionId,
  onSelect,
  className,
}) => (
  <nav aria-label="Вопросы" className={cn('min-w-0', className)}>
    <div className="xl:hidden">
      <select
        aria-label="Вопрос"
        value={selectedQuestionId ?? ''}
        onChange={(event) => onSelect(event.target.value)}
        className="h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-[14px] text-ink"
      >
        {questions.map((question, index) => (
          <option key={question.id} value={question.id}>
            {`Вопрос ${index + 1}${question.isVerified ? ' — подтверждён' : ''}`}
          </option>
        ))}
      </select>
    </div>

    <ul className="hidden border-t border-line-strong xl:block">
      {questions.map((question, index) => {
        const selected = question.id === selectedQuestionId;

        return (
          <li key={question.id} className="border-b border-line">
            <button
              type="button"
              onClick={() => onSelect(question.id)}
              aria-current={selected ? 'true' : undefined}
              className={cn(
                'flex w-full items-start gap-2.5 px-2 py-3 text-left transition-colors',
                selected ? 'bg-well' : 'hover:bg-well/60',
              )}
            >
              <span
                className={cn(
                  'mt-px flex h-5 w-5 shrink-0 items-center justify-center font-display text-[12.5px] leading-none',
                  selected ? 'bg-ink text-paper' : 'text-ink/50',
                )}
              >
                {index + 1}
              </span>

              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13px] leading-snug">{question.text}</span>
                <span className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[12.5px] leading-none text-ink/55">
                    {DIFFICULTY_LABELS[question.difficulty]}
                  </span>
                  {question.isVerified ? (
                    <span className="flex items-center gap-1 text-accent">
                      <LockKeyhole size={13} strokeWidth={1.5} aria-hidden />
                      <span className="sr-only">Подтверждён</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <span aria-hidden className="h-[6px] w-[6px] border border-line-strong" />
                      <span className="sr-only">Не подтверждён</span>
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  </nav>
);
