import type { FC } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { QUIZ_FORMAT_LABELS } from '../../../lib/quiz-labels';
import { cn } from '../../../lib/cn';
import type { Quiz } from '../../../types/models';

interface FormatTileProps {
  quiz: Quiz;
  /** Подпись последней попытки: процент или архетип. */
  progress: string | null;
  /** Плитка на тёмной полосе каталога. */
  inverse?: boolean;
  /** Пройденный опросник, который нельзя открыть заново (текущая попытка). */
  disabled?: boolean;
  onPlay: (quizId: string) => void;
}

/**
 * Плитка формата в каталоге.
 *
 * Три состояния: `Готовится` (не играбельна), `Играть` и `Пройден` с
 * результатом последней попытки. На пройденной плитке подпись меняется на
 * «Ещё раз» при наведении: клик всегда начинает новую попытку.
 */
export const FormatTile: FC<FormatTileProps> = ({
  quiz,
  progress,
  inverse = false,
  disabled = false,
  onPlay,
}) => {
  const title = QUIZ_FORMAT_LABELS[quiz.format].title;
  const available = quiz.status === 'ready';
  const passed = available && (progress !== null || disabled);

  const shell = cn(
    'flex min-h-[74px] w-full flex-col justify-between gap-2 border p-2.5 text-left transition-colors lg:min-h-[76px] lg:p-3',
    inverse ? 'bg-paper' : 'bg-surface',
    'border-line',
    available && !disabled
      ? inverse
        ? 'cursor-pointer border-transparent hover:bg-surface'
        : 'cursor-pointer hover:border-deep hover:bg-well'
      : '',
    !available
      ? inverse
        ? 'border border-dashed border-paper/30 bg-transparent'
        : 'border border-dashed border-line-strong bg-well'
      : '',
    available && disabled ? 'border-line-strong bg-well' : '',
  );

  const name = (
    <span
      className={cn(
        'text-[13px] leading-snug lg:text-[13.5px]',
        available ? 'font-semibold text-ink' : 'font-medium text-ink/60',
        !available && inverse ? 'text-paper/60' : '',
      )}
    >
      {title}
    </span>
  );

  let footer;

  if (!available) {
    footer = (
      <span className={cn('text-[11.5px] leading-none', inverse ? 'text-paper/45' : 'text-ink/45')}>
        Готовится
      </span>
    );
  } else if (passed) {
    footer = (
      <span className="flex w-full items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold leading-none text-deep">
          <Check size={12} strokeWidth={2} aria-hidden />
          {disabled ? (
            'Пройден'
          ) : (
            <>
              <span className="group-hover:hidden">Пройден</span>
              <span className="hidden group-hover:inline">Ещё раз</span>
              <ArrowRight
                size={12}
                strokeWidth={1.5}
                aria-hidden
                className="hidden group-hover:inline"
              />
            </>
          )}
        </span>
        {progress ? (
          <span className="font-mono text-[12px] leading-none tabular-nums text-ink">
            {progress}
          </span>
        ) : null}
      </span>
    );
  } else {
    footer = (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] leading-none text-ink/70">
        Играть
        <ArrowRight size={12} strokeWidth={1.5} aria-hidden />
      </span>
    );
  }

  if (available && !disabled) {
    return (
      <button
        type="button"
        onClick={() => onPlay(quiz.id)}
        aria-label={passed ? `${title}: пройден, начать заново` : `${title}: начать`}
        className={cn(shell, 'group')}
      >
        {name}
        {footer}
      </button>
    );
  }

  return (
    <div className={shell} aria-label={available ? `${title}: пройден` : `${title}: готовится`}>
      {name}
      {footer}
    </div>
  );
};
