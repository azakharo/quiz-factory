import type { FC, ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

export type NoticeTone = 'info' | 'alert' | 'success';

const TONE_CLASSES: Record<NoticeTone, { frame: string; square: string; text: string }> = {
  info: { frame: 'border-line-strong', square: 'bg-dusk', text: 'text-ink' },
  success: { frame: 'border-line-strong', square: 'bg-accent', text: 'text-ink' },
  alert: { frame: 'border-alert/40', square: 'bg-alert', text: 'text-alert' },
};

interface NoticeProps {
  tone?: NoticeTone;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

/** Результат действия: обновление тем, сохранение, сбой мутации. */
export const Notice: FC<NoticeProps> = ({ tone = 'info', children, onDismiss, className }) => (
  <div
    role={tone === 'alert' ? 'alert' : 'status'}
    className={cn(
      'flex items-start gap-2.5 border bg-surface px-3 py-2.5 text-[13px] leading-relaxed',
      TONE_CLASSES[tone].frame,
      className,
    )}
  >
    <span aria-hidden className={cn('mt-[6px] h-[6px] w-[6px] shrink-0', TONE_CLASSES[tone].square)} />
    <div className={cn('min-w-0 flex-1 break-words', TONE_CLASSES[tone].text)}>{children}</div>
    {onDismiss ? (
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Скрыть"
        className="-mr-1 -mt-1 p-1 text-ink/45 transition-colors hover:text-ink"
      >
        <X size={14} strokeWidth={1.5} aria-hidden />
      </button>
    ) : null}
  </div>
);
