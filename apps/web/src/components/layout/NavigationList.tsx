import type { FC } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { NavigationItem } from '../../app/navigation';
import { cn } from '../../lib/cn';

interface NavigationListProps {
  items: NavigationItem[];
  layout: 'rail' | 'strip';
  ariaLabel: string;
  className?: string;
}

/** Активность считается по префиксам, чтобы вложенные маршруты не теряли раздел. */
function isActive(item: NavigationItem, pathname: string): boolean {
  return item.matchPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const NavigationList: FC<NavigationListProps> = ({
  items,
  layout,
  ariaLabel,
  className,
}) => {
  const { pathname } = useLocation();
  const isRail = layout === 'rail';

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        isRail
          ? 'flex flex-col gap-0.5'
          : 'flex items-stretch gap-1 overflow-x-auto border-t border-line px-3',
        className,
      )}
    >
      {items.map((item) => {
        const active = isActive(item, pathname);
        const Icon = item.icon;

        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex items-center gap-2.5 leading-none transition-colors',
              isRail
                ? 'h-[34px] rounded-control px-2 text-[13px]'
                : 'h-11 shrink-0 px-2.5 text-[13px]',
              active
                ? 'bg-well font-semibold text-ink'
                : 'text-ink/60 hover:bg-well/60 hover:text-ink',
            )}
          >
            <Icon
              size={16}
              strokeWidth={1.5}
              aria-hidden
              className={cn('shrink-0', active ? 'text-accent' : 'text-ink/45')}
            />
            <span>{item.label}</span>
            {!isRail && active ? (
              <span aria-hidden className="absolute inset-x-1 bottom-0 h-[2px] bg-accent" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
};
