import type { FC } from 'react';
import { cn } from '../../lib/cn';

interface MeterProps {
  value: number;
  max?: number;
  /** Что измеряется — попадает в доступное имя, а не в подпись под шкалой. */
  label: string;
  ticks?: number;
  showValue?: boolean;
  className?: string;
}

/** Шкала из вертикальных штрихов: сравнивать значения можно взглядом по строке. */
export const Meter: FC<MeterProps> = ({
  value,
  max = 100,
  label,
  ticks = 10,
  showValue = true,
  className,
}) => {
  const safeMax = max > 0 ? max : 100;
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  const filledTicks = Math.round(ratio * ticks);

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        role="img"
        aria-label={`${label}: ${value} из ${safeMax}`}
        className="flex items-end gap-[2px]"
      >
        {Array.from({ length: ticks }, (_, index) => (
          <span
            key={index}
            aria-hidden
            className={cn(
              'h-3 w-[3px]',
              index < filledTicks ? 'bg-accent' : 'bg-line-strong',
            )}
          />
        ))}
      </span>
      {showValue ? (
        <span className="font-display text-[15px] leading-none">{value}</span>
      ) : null}
    </span>
  );
};
