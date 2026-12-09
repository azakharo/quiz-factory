import type { FC } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { paths } from '../app/paths';
import { PageHeading } from '../components/ui/PageHeading';
import { PlaceholderPanel } from '../components/ui/PlaceholderPanel';

/**
 * Неизвестный маршрут. Показывается вне оболочки: у 404 нет текущего режима,
 * поэтому цвет области не применяется.
 */
export const NotFoundPage: FC = () => {
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="px-5 pt-6 md:px-10 md:pt-8">
        <Link to={paths.studio.topics} className="font-display text-[15px] leading-none">
          Фабрика опросников
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[720px] flex-1 items-start px-5 pb-16 pt-12 md:px-10 md:pt-20">
        <div className="w-full">
          <PageHeading
            title="Страница не найдена"
            description="Маршрут не зарегистрирован в приложении. Студия начинается с /studio, плеер — с /play."
          />
          <PlaceholderPanel
            route={pathname}
            items={[
              'Проверьте адрес: возможно, страница ещё не создана',
              'Вернитесь к списку тем, чтобы продолжить с известного маршрута',
            ]}
            note="Такого маршрута нет в роутере."
            next={{ label: 'К списку тем', to: paths.studio.topics }}
          />
        </div>
      </main>
    </div>
  );
};
