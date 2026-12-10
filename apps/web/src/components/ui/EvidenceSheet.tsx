import type { FC, ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface EvidenceSheetProps {
  title: string;
  /** Короткая справка справа от заголовка: оценка, тип, статус. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * Прикреплённый лист-основание. Единственный элемент интерфейса, которому
 * разрешено жёсткое смещение вместо тени: он всегда читается как положенный
 * поверх рабочей бумаги лист.
 */
export const EvidenceSheet: FC<EvidenceSheetProps> = ({
  title,
  aside,
  children,
  className,
  bodyClassName,
}) => (
  <section className={cn('rounded-panel border border-line-strong bg-surface shadow-sheet', className)}>
    <header className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
      <h2 className="text-[13px] font-semibold leading-none">{title}</h2>
      {aside ? <div className="text-[13px] leading-none text-ink/70">{aside}</div> : null}
    </header>
    <div className={cn('px-4 py-4', bodyClassName)}>{children}</div>
  </section>
);
