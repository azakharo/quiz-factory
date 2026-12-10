import type { FC } from 'react';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useClearPlayerHistory } from '../../../hooks';

interface ResetProgressActionProps {
  /** Вызывается после очистки: страница показывает подтверждение. */
  onCleared: () => void;
}

/**
 * Сброс локального прогресса.
 *
 * Действие необратимо и затрагивает только браузер игрока, поэтому требует
 * подтверждения через существующий `ConfirmDialog` (нативный `<dialog>`).
 */
export const ResetProgressAction: FC<ResetProgressActionProps> = ({ onCleared }) => {
  const [open, setOpen] = useState(false);
  const clearHistory = useClearPlayerHistory();

  return (
    <div className="mt-4 flex justify-end">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-[12.5px] leading-none text-ink/60 underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink/60"
      >
        <RotateCcw size={13} strokeWidth={1.5} aria-hidden />
        Сбросить прогресс
      </button>

      <ConfirmDialog
        open={open}
        title="Сбросить прогресс прохождения?"
        confirmLabel="Сбросить"
        tone="danger"
        onConfirm={() => {
          clearHistory();
          setOpen(false);
          onCleared();
        }}
        onCancel={() => setOpen(false)}
      >
        Отметки «Пройден» исчезнут на этом устройстве. Результаты в студии не изменятся.
      </ConfirmDialog>
    </div>
  );
};
