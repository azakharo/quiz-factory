import type { FC } from 'react';
import { Link } from 'react-router-dom';
import type { AppMode } from '../../app/navigation';
import { modeLabels } from '../../app/navigation';
import { paths } from '../../app/paths';
import { cn } from '../../lib/cn';

interface ModeSwitchProps {
  mode: AppMode;
  orientation?: 'vertical' | 'horizontal';
  className?: string;
}

const MODE_LINKS: ReadonlyArray<{ mode: AppMode; to: string }> = [
  { mode: 'studio', to: paths.studio.topics },
  { mode: 'player', to: paths.player.quizzes },
];

/**
 * Переключатель областей Студия / Плеер.
 *
 * Единственное место, где цвет ведёт: активная полоса залита чернилами и
 * смещена жёсткой тенью цвета режима — приём «несовпадения приводки».
 */
export const ModeSwitch: FC<ModeSwitchProps> = ({ mode, orientation = 'vertical', className }) => {
  const isVertical = orientation === 'vertical';

  return (
    <nav
      aria-label="Область приложения"
      className={cn(
        'flex gap-[3px] border border-line-strong bg-surface p-[3px]',
        isVertical ? 'flex-col rounded-panel' : 'flex-row rounded-control',
        className,
      )}
    >
      {MODE_LINKS.map((entry) => {
        const active = entry.mode === mode;
        return (
          <Link
            key={entry.mode}
            to={entry.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center leading-none transition-colors',
              isVertical ? 'h-[34px] justify-start px-3 text-[13px]' : 'h-8 px-2.5 text-[12px]',
              active
                ? 'bg-ink font-semibold text-paper shadow-[3px_3px_0_0_var(--mode-color)]'
                : 'text-ink/60 hover:bg-well hover:text-ink',
            )}
          >
            {modeLabels[entry.mode]}
          </Link>
        );
      })}
    </nav>
  );
};
