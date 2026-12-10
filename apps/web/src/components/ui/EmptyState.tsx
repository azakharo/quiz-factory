import type { FC, ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface EmptyStateProps {
  title: string;
  description?: string;
  /** Действие должно реально создавать данные, а не вести на соседнюю страницу. */
  action?: ReactNode;
  className?: string;
}

/** Пустое состояние в двойной линейке — та же рамка, что у панелей-заглушек. */
export const EmptyState: FC<EmptyStateProps> = ({ title, description, action, className }) => (
  <section className={cn('border border-line p-[3px]', className)}>
    <div className="border border-line-strong bg-surface px-5 py-7 md:px-6 md:py-8">
      <h2 className="text-[15px] font-semibold leading-snug">{title}</h2>
      {description ? (
        <p className="mt-2 max-w-[52ch] text-[13.5px] leading-relaxed text-ink/70">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  </section>
);
