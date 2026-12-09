import type { FC } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/** `/play/attempts/:attemptId` — результат прохождения. Реализация — Этап 11. */
export const AttemptResultPage: FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();

  return (
    <>
      <PageHeading
        title="Результат"
        description="Расчёт по механике опросника: очки, процент правильных ответов и траектория сложности."
      />
      <PlaceholderPanel
        route={`/play/attempts/${attemptId ?? ':attemptId'}`}
        items={[
          'Очки, процент правильных ответов и разбор ответов',
          'Траектория сложности по каждому вопросу',
          'Итоговый архетип и веса для personality_match',
        ]}
        note="Результат прохождения — Этап 11."
        next={{ label: 'К списку опросников', to: paths.player.quizzes }}
      />
    </>
  );
};
