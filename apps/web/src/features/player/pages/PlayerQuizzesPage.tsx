import { useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Notice } from '../../../components/ui/Notice';
import { usePlayerCatalog } from '../../../hooks';
import { PlayerCatalogSkeleton } from '../components/PlayerCatalogSkeleton';
import { PlayerCounts } from '../components/PlayerCounts';
import { ResetProgressAction } from '../components/ResetProgressAction';
import { TopicBand } from '../components/TopicBand';

/**
 * `/play` — каталог опросников, готовых к прохождению (PRD §4.3).
 *
 * Каталог приходит одним запросом: только темы с готовыми опросниками, их
 * пять форматов и счётчики. Отметки «Пройден» добавляются из локальной
 * истории, поэтому очистка браузера обнуляет прогресс, но не каталог.
 */
export const PlayerQuizzesPage: FC = () => {
  const navigate = useNavigate();
  const catalogQuery = usePlayerCatalog();
  const [noticeVisible, setNoticeVisible] = useState(false);

  const catalog = catalogQuery.data;
  const topics = catalog?.topics ?? [];
  const hasTopics = topics.length > 0;

  const handlePlay = (quizId: string): void => {
    navigate(paths.player.quiz(quizId));
  };

  return (
    <>
      <header>
        <h1 className="font-display text-[30px] leading-[1.1] tracking-[-0.02em] md:text-[32px]">
          Опросники
        </h1>
        <p className="mt-2 max-w-[60ch] text-[13.5px] leading-relaxed text-ink/60">
          Темы Хабра за сутки и опросники, готовые к прохождению.
        </p>
      </header>

      {noticeVisible ? (
        <Notice tone="success" className="mt-4" onDismiss={() => setNoticeVisible(false)}>
          Прогресс сброшен.
        </Notice>
      ) : null}

      {catalogQuery.isPending ? <PlayerCatalogSkeleton /> : null}

      {catalogQuery.isError ? (
        <ErrorState
          className="mt-5"
          title="Не удалось загрузить опросники"
          message={toApiError(catalogQuery.error).message}
          onRetry={() => void catalogQuery.refetch()}
          isRetrying={catalogQuery.isFetching}
        />
      ) : null}

      {!catalogQuery.isPending && !catalogQuery.isError && !hasTopics ? (
        <EmptyState
          className="mt-5"
          title="Готовых опросников пока нет"
          description="Опросник появится здесь, когда редактор переведёт его в статус «Готов»."
        />
      ) : null}

      {!catalogQuery.isError && catalog && hasTopics ? (
        <>
          <PlayerCounts topics={catalog.counts.topics} quizzes={catalog.counts.readyQuizzes} />

          <div className="mt-1">
            {topics.map((entry, index) => (
              <TopicBand
                key={entry.topic.id}
                topic={entry.topic}
                quizzes={entry.quizzes}
                index={index + 1}
                isTop={index === 0}
                progressByQuiz={catalogQuery.progressByQuiz}
                onPlay={handlePlay}
              />
            ))}
          </div>

          <ResetProgressAction onCleared={() => setNoticeVisible(true)} />
        </>
      ) : null}
    </>
  );
};
