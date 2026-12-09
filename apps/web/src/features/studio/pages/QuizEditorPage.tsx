import type { FC } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/**
 * `/studio/quizzes/:quizId` — редактор вопросов с трассировкой источника
 * (PRD §4.4, §4.5). Реализация — Этап 10.
 */
export const QuizEditorPage: FC = () => {
  const { quizId } = useParams<{ quizId: string }>();

  return (
    <>
      <PageHeading
        title="Редактор опросника"
        description="Вопросы с источником, цитатой-основанием и защитой подтверждённых фактов от перезаписи."
      />
      <PlaceholderPanel
        route={`/studio/quizzes/${quizId ?? ':quizId'}`}
        items={[
          'Правка текста вопроса, вариантов, правильного ответа и изображения',
          'Подтверждение факта: is_verified защищает вопрос при перегенерации',
          'Статусы draft → in_review → ready и перегенерация недостающих вопросов',
        ]}
        note="Редактор вопросов — Этап 10."
        next={{ label: 'К списку тем', to: paths.studio.topics }}
      />
    </>
  );
};
