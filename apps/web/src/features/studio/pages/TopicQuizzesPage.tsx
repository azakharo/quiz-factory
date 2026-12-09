import type { FC } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/**
 * `/studio/topics/:topicId/quizzes` — пять опросников с прогрессом подэтапов
 * (ADR §3.2). Реализация — Этап 10.
 */
export const TopicQuizzesPage: FC = () => {
  const { topicId } = useParams<{ topicId: string }>();

  return (
    <>
      <PageHeading
        title="Генерация опросников"
        description="Пять независимых фоновых задач: статус и текущий подэтап каждой."
      />
      <PlaceholderPanel
        route={`/studio/topics/${topicId ?? ':topicId'}/quizzes`}
        items={[
          'Прогресс по подэтапам: fetching_context, llm_generating, validating_media, saving',
          'Ошибка этапа: сообщение, failed_stage и кнопка «Повторить»',
          'Поллинг статусов, пока хотя бы один опросник генерируется',
        ]}
        note="Прогресс и повторный запуск — Этап 10."
        next={
          topicId
            ? { label: 'Материалы темы', to: paths.studio.topic(topicId) }
            : { label: 'К списку тем', to: paths.studio.topics }
        }
      />
    </>
  );
};
