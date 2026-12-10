import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { QUIZ_FORMAT_ORDER } from '../../../lib/quiz-labels';
import { cn } from '../../../lib/cn';
import type { StoredAttempt } from '../../../lib/player-history';
import type { Quiz } from '../../../types/models';
import { progressLabel } from '../lib/progress';
import { FormatTile } from './FormatTile';

interface TopicQuizStripProps {
  quizzes: readonly Quiz[];
  /** Опросник только что завершённой попытки — он не открывается заново. */
  currentQuizId: string;
  currentProgress: string | null;
  progressByQuiz: ReadonlyMap<string, StoredAttempt>;
  onPlay: (quizId: string) => void;
}

/**
 * «Ещё по теме»: остальные форматы того же опросника темы.
 *
 * Текущий опросник помечен пройденным и не кликабелен; повторное прохождение
 * доступно кнопкой «Пройти ещё раз» в шапке результата.
 */
export const TopicQuizStrip: FC<TopicQuizStripProps> = ({
  quizzes,
  currentQuizId,
  currentProgress,
  progressByQuiz,
  onPlay,
}) => {
  const ordered = QUIZ_FORMAT_ORDER.flatMap((format) =>
    quizzes.filter((quiz) => quiz.format === format),
  );

  if (ordered.length === 0) return null;

  return (
    <section className="mt-7 border-t border-line pt-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-[21px] font-medium leading-tight">Ещё по теме</h2>
        <Link
          to={paths.player.quizzes}
          className="text-[13px] font-semibold leading-none text-accent underline-offset-4 hover:underline"
        >
          Все опросники
        </Link>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2 lg:grid-cols-5">
        {ordered.map((quiz) => {
          const isCurrent = quiz.id === currentQuizId;
          return (
            <div
              key={quiz.id}
              className={cn(quiz.id === ordered.at(-1)?.id ? 'col-span-2 lg:col-span-1' : '')}
            >
              <FormatTile
                quiz={quiz}
                progress={isCurrent ? currentProgress : progressLabel(progressByQuiz.get(quiz.id))}
                disabled={isCurrent}
                onPlay={onPlay}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
};
