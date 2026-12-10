import { useRef, type FC, type KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';

export interface TabItem {
  id: string;
  label: string;
  /** Реальное число записей — счётчик не показывается, если его нет. */
  count?: number;
}

interface TabsProps {
  items: readonly TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

/** Переключатель видов с клавиатурной навигацией по стрелкам. */
export const Tabs: FC<TabsProps> = ({ items, activeId, onChange, ariaLabel, className }) => {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const lastIndex = items.length - 1;
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = index === lastIndex ? 0 : index + 1;
        break;
      case 'ArrowLeft':
        nextIndex = index === 0 ? lastIndex : index - 1;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = lastIndex;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextItem = items[nextIndex];
    if (!nextItem) return;
    onChange(nextItem.id);
    refs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('flex items-stretch gap-1 border-b border-line', className)}
    >
      {items.map((item, index) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative flex h-10 items-center gap-2 px-2.5 text-[13.5px] leading-none transition-colors',
              active ? 'font-semibold text-ink' : 'text-ink/60 hover:bg-well hover:text-ink',
            )}
          >
            {item.label}
            {typeof item.count === 'number' ? (
              <span
                className={cn(
                  'text-[12.5px] leading-none',
                  active ? 'text-accent' : 'text-ink/45',
                )}
              >
                {item.count}
              </span>
            ) : null}
            {active ? (
              <span aria-hidden className="absolute inset-x-1 -bottom-px h-[2px] bg-accent" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
};
