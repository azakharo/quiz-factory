import type { FC } from 'react';
import { cn } from '../../lib/cn';
import { Button } from './Button';

interface ErrorStateProps {
  title: string;
  /** Текст ошибки от API; длинные сообщения переносятся, а не обрезаются. */
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  className?: string;
}

/** Сбой запроса с точкой повтора. Заменяет область только если данных нет. */
export const ErrorState: FC<ErrorStateProps> = ({
  title,
  message,
  onRetry,
  retryLabel = 'Повторить',
  isRetrying = false,
  className,
}) => (
  <section className={cn('border border-line p-[3px]', className)}>
    <div
      role="alert"
      className="border border-line-strong bg-surface px-5 py-6 md:px-6"
    >
      <p className="flex items-center gap-2 text-[14px] font-semibold leading-snug">
        <span aria-hidden className="h-[6px] w-[6px] shrink-0 bg-alert" />
        {title}
      </p>
      {message ? (
        <p className="mt-2 break-words text-[13.5px] leading-relaxed text-ink/70">{message}</p>
      ) : null}
      {onRetry ? (
        <div className="mt-4">
          <Button size="sm" variant="quiet" isLoading={isRetrying} onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  </section>
);
