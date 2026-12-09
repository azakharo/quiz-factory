import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { modeRootPath, navigationByMode, type AppMode } from '../../app/navigation';
import { ApiStatus } from './ApiStatus';
import { ModeSwitch } from './ModeSwitch';
import { NavigationList } from './NavigationList';

interface AppRailProps {
  mode: AppMode;
}

/**
 * Рельс рабочего стола: название, переключатель областей, разделы текущего
 * режима и статус API. Содержимое рельса меняется вместе с режимом —
 * так граница «Студия / Плеер» читается до прочтения подписи.
 */
export const AppRail: FC<AppRailProps> = ({ mode }) => (
  <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-line px-5 pb-5 pt-6 md:flex">
    <Link
      to={modeRootPath(mode)}
      className="font-display text-[15px] leading-none tracking-[-0.01em]"
    >
      Фабрика опросников
    </Link>
    <div aria-hidden className="mt-3 h-px w-full bg-line-strong" />

    <ModeSwitch mode={mode} orientation="vertical" className="mt-4" />
    <NavigationList
      items={navigationByMode[mode]}
      layout="rail"
      ariaLabel={mode === 'studio' ? 'Разделы студии' : 'Разделы плеера'}
      className="mt-6"
    />

    <div className="mt-auto pt-6">
      <ApiStatus />
    </div>
  </aside>
);
