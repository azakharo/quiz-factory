import { Gamepad2, Newspaper, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { paths } from './paths';

/** Области приложения. Режим — не пункт меню, а позиция переключателя. */
export type AppMode = 'studio' | 'player';

export interface NavigationItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /**
   * Префиксы маршрутов, при которых пункт остаётся активным.
   * Нужны для вложенных страниц: `/studio/topics/:id` не имеет своего пункта.
   */
  matchPrefixes: string[];
}

export const modeLabels: Record<AppMode, string> = {
  studio: 'Студия',
  player: 'Плеер',
};

/** В рельсе показываются только разделы текущего режима. */
export const navigationByMode: Record<AppMode, NavigationItem[]> = {
  studio: [
    {
      label: 'Темы',
      to: paths.studio.topics,
      icon: Newspaper,
      matchPrefixes: [paths.studio.topics, '/studio/quizzes'],
    },
    {
      label: 'Адаптация',
      to: paths.studio.adaptation,
      icon: SlidersHorizontal,
      matchPrefixes: [paths.studio.adaptation],
    },
  ],
  player: [
    {
      label: 'Опросники',
      to: paths.player.quizzes,
      icon: Gamepad2,
      matchPrefixes: [paths.player.quizzes],
    },
  ],
};

/** Корень текущего режима — на него ведёт название приложения. */
export function modeRootPath(mode: AppMode): string {
  return mode === 'studio' ? paths.studio.topics : paths.player.quizzes;
}
