import type { FC } from 'react';
import { formatHoursAgo } from '../../../lib/format';
import { QUIZ_FORMAT_ORDER } from '../../../lib/quiz-labels';
import { cn } from '../../../lib/cn';
import type { StoredAttempt } from '../../../lib/player-history';
import type { Quiz, Topic } from '../../../types/models';
import { progressLabel } from '../lib/progress';
import { FormatTile } from './FormatTile';

interface TopicBandProps {
  topic: Topic;
  quizzes: readonly Quiz[];
  /** Место в каталоге, начиная с 1. */
  index: number;
  /** Первая тема вынесена на тёмную полосу. */
  isTop: boolean;
  progressByQuiz: ReadonlyMap<string, StoredAttempt>;
  onPlay: (quizId: string) => void;
}

/**
 * Полоса темы в каталоге: метрики, время и пять форматов.
 *
 * Первая тема инвертирована — у каталога должен быть один явный вход.
 * Счётчик прогресса считается по готовым опросникам, а не по пяти форматам:
 * обещать «5 из 5», когда играбельны три, нельзя.
 */
export const TopicBand: FC<TopicBandProps> = ({
  topic,
  quizzes,
  index,
  isTop,
  progressByQuiz,
  onPlay,
}) => {
  const readyQuizzes = quizzes.filter((quiz) => quiz.status === 'ready');
  const passedCount = readyQuizzes.filter((quiz) => progressByQuiz.has(quiz.id)).length;

  const ordered = QUIZ_FORMAT_ORDER.flatMap((format) =>
    quizzes.filter((quiz) => quiz.format === format),
  );

  return (
    <section
      aria-labelledby={`topic-${topic.id}`}
      className={cn(
        'border-b border-line py-4 lg:py-5',
        isTop &&
          'mt-4 border-b-0 bg-deep px-4 py-4 text-paper shadow-[4px_4px_0_0_var(--color-accent)] lg:px-6 lg:py-5',
      )}
    >
      <div className="grid grid-cols-2 items-baseline gap-x-4 gap-y-2 lg:grid-cols-[46px_minmax(0,1fr)_auto]">
        <span
          aria-hidden
          className={cn(
            'col-start-1 row-start-1 font-display text-[22px] leading-none tabular-nums lg:text-[26px]',
            isTop ? 'text-paper/45' : 'text-ink/45',
          )}
        >
          {index}
        </span>

        <div
          className={cn(
            'col-start-2 row-start-1 justify-self-end text-right lg:col-start-3 lg:row-start-1',
          )}
        >
          <span
            className={cn(
              'block text-[11px] leading-none',
              isTop ? 'text-paper/60' : 'text-ink/45',
            )}
          >
            Trend score
          </span>
          <span className="font-display text-[24px] leading-none tabular-nums lg:text-[30px]">
            {topic.trendScore}
          </span>
        </div>

        <h2
          id={`topic-${topic.id}`}
          className={cn(
            'col-span-2 row-start-2 font-display font-medium leading-snug tracking-[-0.01em] lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:text-[21px]',
            isTop ? 'text-[19px] text-paper lg:text-[25px]' : 'text-[18px] lg:text-[21px]',
          )}
        >
          {topic.title}
        </h2>

        <p
          className={cn(
            'col-span-2 row-start-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] leading-snug lg:col-start-2 lg:row-start-2 lg:text-[12.5px]',
            isTop ? 'text-paper/70' : 'text-ink/60',
          )}
        >
          <span>{topic.source}</span>
          <span>{formatHoursAgo(topic.hoursAgo)}</span>
          {passedCount > 0 ? (
            <span>
              Пройдено {passedCount} из {readyQuizzes.length}
            </span>
          ) : null}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-5 lg:pl-[62px]">
        {ordered.map((quiz) => (
          <div
            key={quiz.id}
            className={cn(quiz.id === ordered.at(-1)?.id ? 'col-span-2 lg:col-span-1' : '')}
          >
            <FormatTile
              quiz={quiz}
              progress={progressLabel(progressByQuiz.get(quiz.id))}
              inverse={isTop}
              onPlay={onPlay}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
