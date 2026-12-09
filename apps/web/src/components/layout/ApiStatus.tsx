import type { FC } from 'react';
import { useApiHealth } from '../../hooks/use-api-health';
import { cn } from '../../lib/cn';

type HealthTone = 'ok' | 'degraded' | 'offline' | 'pending';

const TONES: Record<HealthTone, { label: string; dot: string }> = {
  ok: { label: 'API на связи', dot: 'bg-accent' },
  degraded: { label: 'API без части зависимостей', dot: 'bg-dusk' },
  offline: { label: 'API недоступен', dot: 'bg-alert' },
  pending: { label: 'Проверка API', dot: 'bg-ink/30' },
};

/**
 * Индикатор доступности backend в подвале рельса.
 *
 * Показывает не только сеть, но и зависимости: PostgreSQL и Redis должны
 * быть в статусе `ok`, иначе ответ `/health` — `degraded`.
 */
export const ApiStatus: FC = () => {
  const { data, isError, isPending } = useApiHealth();

  const tone: HealthTone = isPending
    ? 'pending'
    : isError
      ? 'offline'
      : data?.status === 'ok'
        ? 'ok'
        : 'degraded';

  const details = data
    ? `PostgreSQL: ${data.checks.db}, Redis: ${data.checks.redis}`
    : 'Ответ сервера ещё не получен';

  return (
    <p
      role="status"
      title={details}
      className="flex items-center gap-2 text-[12px] leading-none text-ink/60"
    >
      <span aria-hidden className={cn('h-[6px] w-[6px] shrink-0 rounded-full', TONES[tone].dot)} />
      {TONES[tone].label}
    </p>
  );
};
