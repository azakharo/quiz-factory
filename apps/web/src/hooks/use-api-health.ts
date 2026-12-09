import { useQuery } from '@tanstack/react-query';
import { fetchApiHealth } from '../api/health';
import { queryKeys } from './query-keys';

const HEALTH_POLL_INTERVAL_MS = 30_000;

/**
 * Статус backend (`/health`): PostgreSQL и Redis.
 *
 * Поллинг раз в 30 секунд — достаточно, чтобы индикатор в оболочке
 * оставался правдивым, не нагружая API.
 */
export function useApiHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: fetchApiHealth,
    staleTime: 15_000,
    refetchInterval: HEALTH_POLL_INTERVAL_MS,
    retry: 0,
  });
}
