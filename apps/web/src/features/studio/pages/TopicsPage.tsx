import { useEffect, useMemo, useState, type FC } from 'react';
import { toApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useRefreshTopics, useTopics } from '../../../hooks';
import type { Topic } from '../../../types/models';
import { TopicsLedger } from '../components/TopicsLedger';
import { TopicsSkeleton } from '../components/TopicsSkeleton';
import { TopicsToolbar, type TopicSort } from '../components/TopicsToolbar';
import { TopicEvidence } from '../components/TopicEvidence';

/** Оценка — главный критерий отбора, время публикации — второй. */
function sortTopics(topics: readonly Topic[], sort: TopicSort): Topic[] {
  return [...topics].sort((a, b) => {
    if (sort === 'score') {
      return b.trendScore - a.trendScore || b.discoveredAt.getTime() - a.discoveredAt.getTime();
    }
    return b.discoveredAt.getTime() - a.discoveredAt.getTime();
  });
}

/**
 * `/studio/topics` — ведомость трендовых тем с прикреплённым основанием
 * выбранной строки (PRD §4.1).
 *
 * Список и основание читаются одним взглядом: оценка сравнивается по строкам,
 * а объяснение популярности открывается рядом, не уводя со страницы.
 */
export const TopicsPage: FC = () => {
  const topicsQuery = useTopics();
  const refresh = useRefreshTopics();

  const [sort, setSort] = useState<TopicSort>('score');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [noticeHidden, setNoticeHidden] = useState(false);

  const topics = topicsQuery.data ?? [];
  const sortedTopics = useMemo(() => sortTopics(topics, sort), [topics, sort]);

  useEffect(() => {
    const fallbackId = sortedTopics[0]?.id ?? null;
    setSelectedTopicId((current) =>
      current && sortedTopics.some((topic) => topic.id === current) ? current : fallbackId,
    );
  }, [sortedTopics]);

  const selectedTopic = sortedTopics.find((topic) => topic.id === selectedTopicId) ?? null;

  const handleRefresh = () => {
    setNoticeHidden(false);
    refresh.mutate();
  };

  const refreshResult = noticeHidden ? undefined : refresh.data;
  const refreshError =
    noticeHidden || !refresh.error ? undefined : toApiError(refresh.error).message;

  const hasTopics = sortedTopics.length > 0;

  return (
    <>
      <PageHeading
        title="Темы"
        description="Публикации Хабра за последние сутки: голоса, комментарии и рассчитанный trend score."
      />

      <TopicsToolbar
        topicCount={topics.length}
        sort={sort}
        onSortChange={setSort}
        onRefresh={handleRefresh}
        isRefreshing={refresh.isPending}
        refreshResult={refreshResult}
        refreshError={refreshError}
        onDismissNotice={() => setNoticeHidden(true)}
      />

      <div
        aria-busy={topicsQuery.isPending}
        className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]"
      >
        <div className="min-w-0">
          {topicsQuery.isPending ? <TopicsSkeleton /> : null}

          {topicsQuery.isError && !hasTopics ? (
            <ErrorState
              title="Не удалось загрузить темы"
              message={toApiError(topicsQuery.error).message}
              onRetry={() => void topicsQuery.refetch()}
              isRetrying={topicsQuery.isFetching}
            />
          ) : null}

          {topicsQuery.isError && hasTopics ? (
            <Notice tone="alert" className="mb-3">
              Список не обновился: {toApiError(topicsQuery.error).message}
            </Notice>
          ) : null}

          {!topicsQuery.isPending && !topicsQuery.isError && !hasTopics ? (
            <EmptyState
              title="Темы ещё не загружены"
              description="Обновление запросит публикации за сутки и сохранит метрики в базу. При недоступности источника останутся ранее сохранённые темы."
              action={
                <Button variant="primary" isLoading={refresh.isPending} onClick={handleRefresh}>
                  Обновить темы
                </Button>
              }
            />
          ) : null}

          {hasTopics ? (
            <TopicsLedger
              topics={sortedTopics}
              selectedTopicId={selectedTopicId}
              onSelect={setSelectedTopicId}
            />
          ) : null}
        </div>

        {selectedTopic ? <TopicEvidence topic={selectedTopic} /> : null}
      </div>
    </>
  );
};
