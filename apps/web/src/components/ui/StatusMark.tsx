import type { FC, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type StatusTone = 'accent' | 'alert' | 'dusk' | 'muted';

const TONE_CLASSES: Record<StatusTone, string> = {
  accent: 'bg-accent',
  alert: 'bg-alert',
  dusk: 'bg-dusk',
  muted: 'bg-ink/30',
};

interface StatusMarkProps {
  tone: StatusTone;
  children: ReactNode;
  /** Пустой квадрат — состояние «ещё не наступило», а не цветная точка. */
  hollow?: boolean;
  className?: string;
}

/** Статус — квадрат и подпись, без пилюль и капса. */
export const StatusMark: FC<StatusMarkProps> = ({ tone, children, hollow = false, className }) => (
  <span className={cn('inline-flex items-center gap-2 text-[13px] leading-none', className)}>
    <span
      aria-hidden
      className={cn('h-[6px] w-[6px] shrink-0', hollow ? 'border border-line-strong' : TONE_CLASSES[tone])}
    />
    {children}
  </span>
);
