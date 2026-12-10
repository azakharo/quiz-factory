import type { FC, ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface ToolbarProps {
  /** Слева — факты о наборе данных: количество, время, результат обновления. */
  meta?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Служебная полоса между заголовком и рабочей областью. */
export const Toolbar: FC<ToolbarProps> = ({ meta, children, className }) => (
  <header
    className={cn(
      'flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-y border-line py-3',
      className,
    )}
  >
    <div className="min-w-0 text-[13px] leading-snug text-ink/70">{meta}</div>
    {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
  </header>
);
