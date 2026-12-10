import type {
  FC,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';

const CONTROL_CLASSES =
  'w-full min-w-0 rounded-control border bg-surface px-3 text-[14px] leading-6 text-ink transition-colors placeholder:text-ink/35 disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent disabled:text-ink/45';

interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

/** Подпись, подсказка и ошибка одного контроля. */
export const Field: FC<FieldProps> = ({ label, htmlFor, hint, error, children, className }) => {
  const messageId = `${htmlFor}-message`;

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-semibold leading-snug">
        {label}
      </label>
      {hint ? <p className="mt-1 text-[12.5px] leading-snug text-ink/60">{hint}</p> : null}
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={messageId} className="mt-1.5 text-[12.5px] leading-snug text-alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const TextInput: FC<TextInputProps> = ({ invalid = false, className, ...rest }) => (
  <input
    {...rest}
    aria-invalid={invalid || undefined}
    className={cn(
      CONTROL_CLASSES,
      'h-11 md:h-10',
      invalid ? 'border-dashed border-alert' : 'border-line-strong focus:border-accent',
      className,
    )}
  />
);

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const TextArea: FC<TextAreaProps> = ({ invalid = false, className, ...rest }) => (
  <textarea
    {...rest}
    aria-invalid={invalid || undefined}
    className={cn(
      CONTROL_CLASSES,
      'py-2 leading-relaxed',
      invalid ? 'border-dashed border-alert' : 'border-line-strong focus:border-accent',
      className,
    )}
  />
);

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: readonly SelectOption[];
  invalid?: boolean;
}

export const Select: FC<SelectProps> = ({ options, invalid = false, className, ...rest }) => (
  <div className="relative">
    <select
      {...rest}
      aria-invalid={invalid || undefined}
      className={cn(
        CONTROL_CLASSES,
        'h-11 appearance-none pr-9 md:h-10',
        invalid ? 'border-dashed border-alert' : 'border-line-strong focus:border-accent',
        className,
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    <ChevronDown
      size={16}
      strokeWidth={1.5}
      aria-hidden
      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/50"
    />
  </div>
);
