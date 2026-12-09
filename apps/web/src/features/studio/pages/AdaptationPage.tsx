import type { FC } from 'react';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/** `/studio/adaptation` — профиль адаптации и журнал изменений (PRD §4.6). Этап 10. */
export const AdaptationPage: FC = () => (
  <>
    <PageHeading
      title="Адаптация"
      description="Профиль редакции, который применяется к каждой следующей генерации опросников."
    />
    <PlaceholderPanel
      route={paths.studio.adaptation}
      items={[
        'Параметры: предпочтительная сложность, максимальная длина вопроса, тон',
        'Журнал изменений с причиной: manual или auto',
        'Наглядная связь параметров с поведением генерации',
      ]}
      note="Панель адаптации — Этап 10."
      next={{ label: 'К списку тем', to: paths.studio.topics }}
    />
  </>
);
