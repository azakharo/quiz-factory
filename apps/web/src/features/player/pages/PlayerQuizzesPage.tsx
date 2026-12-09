import type { FC } from 'react';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/** `/play` — список опросников в статусе ready. Реализация — Этап 11. */
export const PlayerQuizzesPage: FC = () => (
  <>
    <PageHeading
      title="Опросники"
      description="Готовые опросники: в плеере показываются только прошедшие проверку до статуса ready."
    />
    <PlaceholderPanel
      route={paths.player.quizzes}
      items={[
        'Список по темам с форматом и механикой опросника',
        'Механики: выбор ответа, угадывание по изображению, шкала архетипов',
        'Пустое состояние, если ни один опросник ещё не готов',
      ]}
      note="Список опросников — Этап 11."
      next={{ label: 'Студия: темы', to: paths.studio.topics }}
    />
  </>
);
