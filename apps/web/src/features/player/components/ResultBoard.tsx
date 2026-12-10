import type { FC } from 'react';
import { formatDateTime } from '../../../lib/format';
import { QUIZ_FORMAT_LABELS, QUIZ_MECHANIC_LABELS } from '../../../lib/quiz-labels';
import type { AttemptReview } from '../../../types/models';

interface ResultBoardProps {
  review: AttemptReview;
}

const Meta: FC<{ label: string; value: string; strong?: boolean; mono?: boolean }> = ({
  label,
  value,
  strong = false,
  mono = false,
}) => (
  <div>
    <span className="block text-[12px] leading-none text-ink/60">{label}</span>
    <span
      className={[
        'mt-1.5 block text-[13.5px] leading-snug',
        strong ? 'font-semibold' : '',
        mono ? 'font-mono tabular-nums' : '',
      ].join(' ')}
    >
      {value}
    </span>
  </div>
);

/**
 * Табло результата: процент и число верных (для архетипов — итоговый
 * архетип и веса), рядом тема, механика и дата.
 */
export const ResultBoard: FC<ResultBoardProps> = ({ review }) => {
  const { attempt, quiz, topic } = review;
  const result = attempt.result;
  const score = result?.type === 'score' ? result : null;
  const archetype = result?.type === 'archetype' ? result : null;

  const weights = archetype
    ? Object.entries(archetype.weights)
        .sort(([, left], [, right]) => right - left)
        .slice(0, 5)
    : [];

  return (
    <section className="mt-4 border border-line bg-surface p-5 shadow-[4px_4px_0_0_var(--color-deep)] lg:p-7">
      <div className="grid gap-5 lg:grid-cols-[auto_auto_minmax(0,1fr)] lg:gap-11">
        <div>
          <span className="block text-[12px] leading-none text-ink/60">
            {archetype ? 'Архетип' : 'Процент верных'}
          </span>
          {archetype ? (
            <p className="mt-2 max-w-[16ch] font-display text-[34px] leading-[1.05] tracking-[-0.01em] lg:text-[44px]">
              {archetype.archetype ?? '—'}
            </p>
          ) : (
            <p className="mt-2 flex items-baseline gap-0.5 font-display text-[64px] leading-[0.86] tracking-[-0.03em] tabular-nums lg:text-[92px]">
              {score?.percentage ?? 0}
              <span className="text-[22px] text-ink/45 lg:text-[30px]">%</span>
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {score ? (
            <div>
              <span className="block text-[12px] leading-none text-ink/60">Верных</span>
              <p className="mt-2 flex items-baseline gap-1.5 font-display text-[36px] leading-none tabular-nums lg:text-[50px]">
                {score.correct}
                <span className="text-[15px] text-ink/45 lg:text-[20px]">/{score.total}</span>
              </p>
            </div>
          ) : null}
          <div>
            <span className="block text-[12px] leading-none text-ink/60">Опросник</span>
            <span className="mt-1.5 block text-[14px] font-semibold leading-snug lg:text-[14.5px]">
              {QUIZ_FORMAT_LABELS[quiz.format].title}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3.5 lg:ml-auto lg:max-w-[320px]">
          <Meta label="Тема" value={topic.title} strong />
          <Meta label="Механика" value={QUIZ_MECHANIC_LABELS[quiz.mechanic]} />
          <Meta label="Дата" value={formatDateTime(attempt.createdAt)} mono />
        </div>
      </div>

      {weights.length > 0 ? (
        <div className="mt-5 border-t border-line pt-4">
          <h2 className="text-[13px] font-semibold leading-none">Веса архетипов</h2>
          <dl className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {weights.map(([name, weight]) => (
              <div
                key={name}
                className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 text-[13px]"
              >
                <dt className="min-w-0 truncate text-ink/70">{name}</dt>
                <dd className="font-mono tabular-nums">{weight}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </section>
  );
};
