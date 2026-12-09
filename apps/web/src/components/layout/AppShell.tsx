import type { FC } from 'react';
import { Outlet } from 'react-router-dom';
import type { AppMode } from '../../app/navigation';
import { AppRail } from './AppRail';
import { MobileHeader } from './MobileHeader';

interface AppShellProps {
  mode: AppMode;
}

/**
 * Оболочка приложения (Этап 9).
 *
 * Левая полоса содержимого окрашена цветом текущего режима — Студия и Плеер
 * различаются до чтения текста. Сама полоса — единственное декоративное
 * цветовое пятно в рабочей зоне.
 */
export const AppShell: FC<AppShellProps> = ({ mode }) => (
  <div data-mode={mode} className="flex min-h-dvh flex-col bg-paper text-ink md:flex-row">
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-line-strong focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px]"
    >
      К содержимому
    </a>

    <AppRail mode={mode} />
    <MobileHeader mode={mode} />

    <div className="flex min-w-0 flex-1 flex-col md:border-l-[3px] md:border-l-(--mode-color)">
      <main
        id="main"
        className="mx-auto w-full max-w-[1152px] flex-1 px-5 pb-16 pt-7 md:px-10 md:pt-11"
      >
        <Outlet />
      </main>
    </div>
  </div>
);
