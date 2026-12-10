import type { FC } from 'react';
import type { RefreshTopicsResultDto } from '@quiz-factory/shared';
import { Button } from '../../../components/ui/Button';
import { Notice } from '../../../components/ui/Notice';
import { Toolbar } from '../../../components/ui/Toolbar';
import { cn } from '../../../lib/cn';
import { formatNumber } from '../lib/format';

export type TopicSort = 'score' | 'time';

const SORT_OPTIONS: readonly { value: TopicSort; label: string }[] = [
  { value: 'score', label: 'По оценке' },
  { value: 'time', label: 'По времени' },
];

interface TopicsToolbarProps {
  topicCount: number;
  sort: TopicSort;
  onSortChange: (sort: TopicSort) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  refreshResult?: RefreshTopicsResultDto | undefined;
  refreshError?: string | undefined;
  onDismissNotice?: (() => void) | undefined;
}

/** Служебная полоса списка тем: порядок, обновление и результат обновления. */
export const TopicsToolbar: FC<TopicsToolbarProps> = ({
  topicCount,
  sort,
  onSortChange,
  onRefresh,
  isRefreshing,
  refreshResult,
  refreshError,
  onDismissNotice,
}) => {
  const notice = refreshError ? (
    <Notice tone="alert" onDismiss={onDismissNotice} className="mt-3">
      Не удалось обновить темы: {refreshError}
    </Notice>
  ) : refreshResult?.source === 'cache' ? (
    <Notice tone="alert" onDismiss={onDismissNotice} className="mt-3">
      Источник недоступен, показаны сохранённые темы
      {refreshResult.fallbackReason ? `: ${refreshResult.fallbackReason}` : '.'}
    </Notice>
  ) : refreshResult ? (
    <Notice tone="info" onDismiss={onDismissNotice} className="mt-3">
      {`Обновлено из живого источника: добавлено ${formatNumber(refreshResult.saved)}, обновлено ${formatNumber(refreshResult.updated)}.`}
    </Notice>
  ) : null;

  return (
    <div className="mt-6">
      <Toolbar meta={`Сохранённых тем: ${formatNumber(topicCount)}`}>
        <div
          role="group"
          aria-label="Порядок тем"
          className="flex items-stretch gap-[3px] border border-line-strong bg-surface p-[3px]"
        >
          {SORT_OPTIONS.map((option) => {
            const active = option.value === sort;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onSortChange(option.value)}
                className={cn(
                  'h-8 px-2.5 text-[13px] leading-none transition-colors',
                  active
                    ? 'bg-ink font-semibold text-paper'
                    : 'text-ink/60 hover:bg-well hover:text-ink',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <Button variant="primary" isLoading={isRefreshing} onClick={onRefresh}>
          Обновить темы
        </Button>
      </Toolbar>
      {notice}
    </div>
  );
};
