import { useEffect, useId, useRef, type FC, type ReactNode } from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Подтверждение блокирующего действия (перегенерация, потеря правок).
 *
 * Построено на нативном `<dialog>`: браузер сам держит фокус внутри,
 * закрывает по Esc и возвращает фокус на инициатора.
 */
export const ConfirmDialog: FC<ConfirmDialogProps> = ({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Отмена',
  tone = 'primary',
  isPending = false,
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto max-h-[85dvh] w-[min(440px,calc(100vw-2rem))] overflow-auto rounded-panel border border-line-strong bg-surface p-0 text-ink shadow-sheet backdrop:bg-ink/45"
    >
      <div className="px-6 pt-5">
        <h2 id={titleId} className="font-display text-[18px] leading-tight">
          {title}
        </h2>
        <div id={bodyId} className="mt-2.5 text-[13.5px] leading-relaxed text-ink/70">
          {children}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="ghost" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={tone} isLoading={isPending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
};
