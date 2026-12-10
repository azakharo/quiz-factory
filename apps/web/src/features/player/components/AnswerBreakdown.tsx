import type { FC } from 'react';
import { Check, X } from 'lucide-react';
import { DIFFICULTY_LABELS } from '../../../lib/quiz-labels';
import { cn } from '../../../lib/cn';
import type { QuizMechanic } from '../../../types/models';
import type { AttemptBreakdownRow } from '../lib/types';

interface AnswerBreakdownProps {
  rows: readonly AttemptBreakdownRow[];
  /** У личностного теста нет правильных ответов — колонка и знак не нужны. */
  mechanic: QuizMechanic;
}

const Mark: FC<{ isCorrect: boolean | null }> = ({ isCorrect }) => {
  if (isCorrect === null) {
    return <span className="block text-[13px] leading-none text-ink/45">—</span>;
  }
  return isCorrect ? (
    <Check size={17} strokeWidth={1.5} aria-label="Верно" className="text-deep" />
  ) : (
    <X size={17} strokeWidth={1.5} aria-label="Неверно" className="text-alert" />
  );
};

/**
 * Разбор ответов: на широком экране — таблица, на узком — карточки.
 *
 * Ошибочная строка подкрашена и в таблице, и в карточке; пометка дублируется
 * иконкой, а не только цветом. Вопрос, удалённый перегенерацией, не пропадает
 * из разбора.
 */
export const AnswerBreakdown: FC<AnswerBreakdownProps> = ({ rows, mechanic }) => {
  const isPersonality = mechanic === 'personality_match';

  return (
    <section className="mt-7 border-t border-line-strong pt-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-[21px] font-medium leading-tight">Разбор ответов</h2>
        <span className="text-[12.5px] leading-none text-ink/60">
          {rows.length} {rows.length === 1 ? 'вопрос' : 'вопросов'}
        </span>
      </div>

      <table className="mt-3 hidden w-full border-collapse text-left lg:table">
        <thead>
          <tr className="border-b border-line-strong">
            <th scope="col" className="w-9 pb-2 pr-3 text-[12px] font-semibold text-ink/60">
              <span className="sr-only">Номер</span>
            </th>
            <th scope="col" className="pb-2 pr-3 text-[12px] font-semibold text-ink/60">
              Вопрос
            </th>
            <th scope="col" className="w-[190px] pb-2 pr-3 text-[12px] font-semibold text-ink/60">
              {isPersonality ? 'Ваш выбор' : 'Ваш ответ'}
            </th>
            {isPersonality ? null : (
              <th scope="col" className="w-[190px] pb-2 pr-3 text-[12px] font-semibold text-ink/60">
                Верный ответ
              </th>
            )}
            <th scope="col" className="w-[110px] pb-2 pr-3 text-[12px] font-semibold text-ink/60">
              Сложность
            </th>
            {isPersonality ? null : (
              <th scope="col" className="w-9 pb-2">
                <span className="sr-only">Результат</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.questionId}
              className={cn(
                'border-b border-line align-top',
                row.isCorrect === false && 'bg-alert/5',
              )}
            >
              <td className="py-3 pr-3 font-display text-[13px] leading-none tabular-nums text-ink/45">
                {row.number}
              </td>
              <td className="max-w-[44ch] py-3 pr-3 text-[14px] leading-relaxed">
                {row.questionText ?? 'Вопрос недоступен'}
              </td>
              <td
                className={cn(
                  'py-3 pr-3 text-[13.5px] leading-snug',
                  row.isCorrect === false ? 'text-alert' : 'text-ink/60',
                )}
              >
                {row.selectedOptionText}
              </td>
              {isPersonality ? null : (
                <td className="py-3 pr-3 text-[13.5px] font-semibold leading-snug">
                  {row.correctOptionText ?? '—'}
                </td>
              )}
              <td className="whitespace-nowrap py-3 pr-3 text-[13px] leading-snug text-ink/60">
                {DIFFICULTY_LABELS[row.difficulty]}
              </td>
              {isPersonality ? null : (
                <td className="py-3">
                  <span className="flex justify-end">
                    <Mark isCorrect={row.isCorrect} />
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="mt-3 lg:hidden">
        {rows.map((row) => (
          <li
            key={row.questionId}
            className={cn('border-b border-line py-3', row.isCorrect === false && 'bg-alert/5')}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="font-display text-[13px] leading-none tabular-nums text-ink/45">
                {row.number}
              </span>
              <span className="text-[12.5px] leading-none text-ink/60">
                {DIFFICULTY_LABELS[row.difficulty]}
              </span>
              {isPersonality ? null : <Mark isCorrect={row.isCorrect} />}
            </div>
            <p className="mt-1.5 text-[14px] leading-snug">
              {row.questionText ?? 'Вопрос недоступен'}
            </p>
            <dl className={cn('mt-2 grid gap-2', isPersonality ? 'grid-cols-1' : 'grid-cols-2')}>
              <div>
                <dt className="text-[11.5px] leading-none text-ink/60">
                  {isPersonality ? 'Ваш выбор' : 'Ваш ответ'}
                </dt>
                <dd
                  className={cn(
                    'mt-1 text-[13.5px] leading-snug',
                    row.isCorrect === false ? 'text-alert' : 'text-ink/70',
                  )}
                >
                  {row.selectedOptionText}
                </dd>
              </div>
              {isPersonality ? null : (
                <div>
                  <dt className="text-[11.5px] leading-none text-ink/60">Верный ответ</dt>
                  <dd className="mt-1 text-[13.5px] font-semibold leading-snug">
                    {row.correctOptionText ?? '—'}
                  </dd>
                </div>
              )}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
};
