import type { FC } from 'react';

interface PlayerCountsProps {
  topics: number;
  quizzes: number;
}

/**
 * Счётчики каталога.
 *
 * Оба числа — реальные величины из ответа сервера: сколько тем с готовыми
 * опросниками и сколько опросников можно пройти.
 */
export const PlayerCounts: FC<PlayerCountsProps> = ({ topics, quizzes }) => (
  <dl className="mt-4 flex gap-8 border-y border-line-strong py-3.5 lg:mt-5 lg:gap-9">
    <div>
      <dt className="text-[12px] leading-none text-ink/60">Темы</dt>
      <dd className="mt-1.5 font-display text-[26px] leading-none tabular-nums lg:text-[32px]">
        {topics}
      </dd>
    </div>
    <div>
      <dt className="text-[12px] leading-none text-ink/60">Опросники</dt>
      <dd className="mt-1.5 font-display text-[26px] leading-none tabular-nums lg:text-[32px]">
        {quizzes}
      </dd>
    </div>
  </dl>
);
