import type { FC } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/**
 * `/play/quizzes/:quizId` — прохождение с адаптивной сложностью
 * (ADR §3.4). Реализация — Этап 11.
 */
export const PlayQuizPage: FC = () => {
  const { quizId } = useParams<{ quizId: string }>();

  return (
    <>
      <PageHeading
        title="Прохождение"
        description="Вопросы текущего опросника с мгновенной обратной связью и адаптивной сложностью."
      />
      <PlaceholderPanel
        route={`/play/quizzes/${quizId ?? ':quizId'}`}
        items={[
          'Рендер трёх механик: single_choice, media_guess, personality_match',
          'Обратная связь после ответа: объяснение и цитата-основание',
          'Индикатор сложности: серия правильных ответов повышает уровень',
        ]}
        note="Прохождение — Этап 11."
        next={{ label: 'К списку опросников', to: paths.player.quizzes }}
      />
    </>
  );
};
