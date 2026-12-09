import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { modeRootPath, navigationByMode, type AppMode } from '../../app/navigation';
import { ModeSwitch } from './ModeSwitch';
import { NavigationList } from './NavigationList';

interface MobileHeaderProps {
  mode: AppMode;
}

/**
 * Узкий экран: рельс недоступен, поэтому переключатель становится
 * двухсегментной полосой в шапке, а разделы — горизонтальной лентой.
 */
export const MobileHeader: FC<MobileHeaderProps> = ({ mode }) => (
  <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm md:hidden">
    <div className="flex h-14 items-center justify-between gap-3 px-4">
      <Link
        to={modeRootPath(mode)}
        className="font-display text-[14px] leading-none tracking-[-0.01em]"
      >
        Фабрика опросников
      </Link>
      <ModeSwitch mode={mode} orientation="horizontal" />
    </div>
    <NavigationList
      items={navigationByMode[mode]}
      layout="strip"
      ariaLabel={mode === 'studio' ? 'Разделы студии' : 'Разделы плеера'}
    />
  </header>
);
