import type { FC } from 'react';
import { DIFFICULTY_LABELS } from '../../../lib/quiz-labels';
import type { Difficulty } from '../../../types/models';
import { ProgressSegments } from './ProgressSegments';

interface PlayBoardProps {
  quizTitle: string;
  topicTitle: string;
  /** Номер текущего вопроса, начиная с 1. */
  questionNumber: number;
  questionCount: number;
  difficulty: Difficulty | null;
  score: number;
  answeredCount: number;
  results: readonly (boolean | null)[];
  /** Индекс показанного вопроса; `-1` — показывается вердикт. */
  currentIndex: number;
  /** У личностного теста нет правильных ответов — счёт не показывается. */
  showScore?: boolean;
}

/**
 * Табло прохождения: номер вопроса — главный объект, рядом счёт и сложность.
 *
 * Значения приходят из ответов сервера; табло ничего не пересчитывает.
 */
export const PlayBoard: FC<PlayBoardProps> = ({
  quizTitle,
  topicTitle,
  questionNumber,
  questionCount,
  difficulty,
  score,
  answeredCount,
  results,
  currentIndex,
  showScore = true,
}) => (
  <section aria-label="Ход прохождения" className="mt-3 border-b border-line-strong pb-3.5">
    <div className="flex items-end justify-between gap-3 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-end lg:gap-8">
      <div className="shrink-0">
        <span className="block text-[11.5px] leading-none text-ink/60">Вопрос</span>
        <p className="mt-1.5 flex items-baseline gap-1 font-display text-[46px] leading-[0.88] tracking-[-0.03em] tabular-nums lg:text-[66px]">
          {questionNumber}
          <span className="text-[15px] text-ink/45 lg:text-[19px]">/{questionCount}</span>
        </p>
      </div>

      <div className="hidden min-w-0 pb-1 lg:block">
        <h2 className="font-display text-[19px] font-semibold leading-tight">{quizTitle}</h2>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/60">{topicTitle}</p>
        <ProgressSegments
          count={questionCount}
          results={results}
          currentIndex={currentIndex}
          className="mt-2.5 max-w-[560px]"
        />
      </div>

      <div className="flex gap-[18px] pb-1 lg:gap-[30px]">
        <div>
          <span className="block text-[11.5px] leading-none text-ink/60">Сложность</span>
          <span className="mt-1 block text-[14px] font-semibold leading-none">
            {difficulty ? DIFFICULTY_LABELS[difficulty] : '—'}
          </span>
        </div>
        {showScore ? (
          <div>
            <span className="block text-[11.5px] leading-none text-ink/60">Счёт</span>
            <span className="mt-1 flex items-baseline gap-1 font-display text-[20px] leading-none tabular-nums lg:text-[25px]">
              {score}
              {answeredCount > 0 ? (
                <span className="text-[12px] text-ink/45 lg:text-[14px]">/{answeredCount}</span>
              ) : null}
            </span>
          </div>
        ) : null}
      </div>
    </div>

    <div className="mt-3 lg:hidden">
      <h2 className="font-display text-[18px] font-semibold leading-tight">{quizTitle}</h2>
      <p className="mt-1 text-[12.5px] leading-snug text-ink/60">{topicTitle}</p>
      <ProgressSegments
        count={questionCount}
        results={results}
        currentIndex={currentIndex}
        className="mt-2.5"
      />
    </div>
  </section>
);
