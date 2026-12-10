import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { Meter } from '../../../components/ui/Meter';
import { cn } from '../../../lib/cn';
import type { Topic } from '../../../types/models';
import { formatHoursAgo, hostnameOf, plural } from '../lib/format';

interface TopicsLedgerProps {
  topics: readonly Topic[];
  selectedTopicId: string | null;
  onSelect: (topicId: string) => void;
}

/**
 * Список тем — наборная ведомость, а не сетка карточек: строки сравниваются
 * построчно, выбранная тема подсвечена заливкой и меткой у номера.
 */
export const TopicsLedger: FC<TopicsLedgerProps> = ({ topics, selectedTopicId, onSelect }) => (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse text-left" aria-label="Темы">
      <thead>
        <tr className="border-b border-line-strong">
          <th scope="col" className="w-8 py-2.5 pl-2 pr-2">
            <span className="sr-only">Место</span>
          </th>
          <th scope="col" className="py-2.5 pr-3 text-[13px] font-semibold text-ink/60">
            Тема
          </th>
          <th
            scope="col"
            className="hidden w-[104px] py-2.5 pr-3 text-[13px] font-semibold text-ink/60 sm:table-cell"
          >
            Сигналы
          </th>
          <th
            scope="col"
            className="w-[84px] py-2.5 pr-3 text-right text-[13px] font-semibold text-ink/60"
          >
            Оценка
          </th>
          <th scope="col" className="hidden w-[150px] py-2.5 lg:table-cell">
            <span className="sr-only">Действие</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {topics.map((topic, index) => {
          const selected = topic.id === selectedTopicId;

          return (
            <tr
              key={topic.id}
              aria-selected={selected}
              className={cn(
                'border-b border-line align-middle transition-colors',
                selected ? 'bg-well' : 'hover:bg-well/60',
              )}
            >
              <td className="relative py-3 pl-2 pr-2">
                {selected ? (
                  <span aria-hidden className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 bg-accent" />
                ) : null}
                <span className="font-display text-[13px] leading-none text-ink/45">
                  {index + 1}
                </span>
              </td>

              <td className="py-3 pr-3">
                <button
                  type="button"
                  onClick={() => onSelect(topic.id)}
                  aria-current={selected ? 'true' : undefined}
                  className="block w-full text-left"
                >
                  <span className="line-clamp-2 text-[14px] font-semibold leading-snug">
                    {topic.title}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] leading-none text-ink/60">
                    <span>{topic.source}</span>
                    <span>{formatHoursAgo(topic.hoursAgo)}</span>
                    <span className="font-mono text-[12px] text-ink/40">
                      {hostnameOf(topic.postUrl)}
                    </span>
                  </span>
                </button>
              </td>

              <td className="hidden py-3 pr-3 sm:table-cell">
                <span className="block text-[13px] leading-snug text-ink/70">
                  {plural(topic.upvotes, 'голос', 'голоса', 'голосов')}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink/70">
                  {plural(topic.comments, 'комментарий', 'комментария', 'комментариев')}
                </span>
              </td>

              <td className="py-3 pr-3 text-right">
                <span className="font-display text-[20px] leading-none">{topic.trendScore}</span>
                <Meter
                  value={topic.trendScore}
                  label="Trend score"
                  showValue={false}
                  className="mt-1.5 hidden sm:inline-flex"
                />
              </td>

              <td className="hidden py-3 text-right lg:table-cell">
                <Link
                  to={paths.studio.topic(topic.id)}
                  className="text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
                >
                  Открыть материалы
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
