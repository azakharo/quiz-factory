import type { ButtonHTMLAttributes, FC } from 'react';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'quiet' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'border-accent bg-accent text-paper hover:border-yale hover:bg-yale',
  quiet: 'border-line-strong bg-surface text-ink hover:bg-well',
  ghost: 'border-transparent text-ink/70 hover:bg-well hover:text-ink',
  danger: 'border-alert/40 bg-surface text-alert hover:bg-alert/5',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5',
  md: 'h-10 px-3.5',
};

/**
 * Классы действия вынесены отдельно: тот же вид нужен ссылкам
 * (`<Link className={buttonClass('quiet', 'sm')}>`), и дублировать их нельзя.
 */
export function buttonClass(
  variant: ButtonVariant = 'quiet',
  size: ButtonSize = 'md',
  className?: string,
): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-control border text-[13.5px] font-semibold leading-none transition-colors',
    'disabled:cursor-not-allowed disabled:border-dashed disabled:border-line-strong disabled:bg-transparent disabled:text-ink/45',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /** Показывает вращающийся индикатор и блокирует повторное нажатие. */
  isLoading?: boolean;
}

export const Button: FC<ButtonProps> = ({
  variant = 'quiet',
  size = 'md',
  icon: Icon,
  isLoading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}) => (
  <button
    {...rest}
    type={type}
    disabled={disabled === true || isLoading}
    className={buttonClass(variant, size, className)}
  >
    {isLoading ? (
      <LoaderCircle size={16} strokeWidth={1.5} aria-hidden className="motion-safe:animate-spin" />
    ) : Icon ? (
      <Icon size={16} strokeWidth={1.5} aria-hidden />
    ) : null}
    {children}
  </button>
);
