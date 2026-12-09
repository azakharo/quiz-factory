import type { FC } from 'react';
import { paths } from '../../../app/paths';
import { PageHeading } from '../../../components/ui/PageHeading';
import { PlaceholderPanel } from '../../../components/ui/PlaceholderPanel';

/** `/studio/topics` — список трендовых тем (PRD §4.1). Реализация — Этап 10. */
export const TopicsPage: FC = () => (
  <>
    <PageHeading
      title="Темы"
      description="Публикации Хабра за последние сутки: голоса, комментарии и рассчитанный trend score."
    />
    <PlaceholderPanel
      route={paths.studio.topics}
      items={[
        'Список тем с метриками и оценкой популярности',
        'Обоснование популярности и ссылка на публикацию',
        'Обновление списка: живой парсинг или данные из кэша',
        'Скелетоны загрузки и пустое состояние',
      ]}
      note="Список и обновление — Этап 10."
      next={{ label: 'Настройки адаптации', to: paths.studio.adaptation }}
    />
  </>
);
