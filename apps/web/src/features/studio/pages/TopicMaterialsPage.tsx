import type { FC } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/** `/studio/topics/:topicId` — материалы темы и запуск генерации. Этап 10. */
export const TopicMaterialsPage: FC = () => {
  const { topicId } = useParams<{ topicId: string }>();

  return (
    <>
      <PageHeading
        title="Материалы темы"
        description="Текстовые фрагменты и изображения, собранные по выбранной теме, со ссылками на первоисточники."
      />
      <PlaceholderPanel
        route={`/studio/topics/${topicId ?? ':topicId'}`}
        items={[
          'Собранные материалы: текст, изображения, лицензия медиа',
          'Переход по ссылке на первоисточник для ручной проверки',
          'Кнопка «Создать 5 опросников» и переход к прогрессу',
        ]}
        note="Страница темы — Этап 10."
        next={
          topicId
            ? { label: 'Прогресс генерации', to: paths.studio.topicQuizzes(topicId) }
            : { label: 'К списку тем', to: paths.studio.topics }
        }
      />
    </>
  );
};
