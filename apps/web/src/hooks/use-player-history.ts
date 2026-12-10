import { useCallback, useSyncExternalStore } from 'react';
import { playerHistory, type StoredAttempt } from '../lib/player-history';

/**
 * Доступ к локальной истории прохождений (Этап 11).
 *
 * `useSyncExternalStore` получает стабильный снимок из `playerHistory`, поэтому
 * все плитки каталога и экран результата видят одно и то же состояние, а
 * изменения в другой вкладке подхватываются через событие `storage`.
 */

const NO_HISTORY: readonly StoredAttempt[] = [];

const getServerSnapshot = (): readonly StoredAttempt[] => NO_HISTORY;

export function usePlayerHistory(): readonly StoredAttempt[] {
  return useSyncExternalStore(playerHistory.subscribe, playerHistory.read, getServerSnapshot);
}

/** Запись попытки: идемпотентна по `attemptId`. */
export function useRecordAttempt(): (entry: StoredAttempt) => void {
  return useCallback((entry: StoredAttempt) => playerHistory.record(entry), []);
}

/** Сброс прогресса на этом устройстве. */
export function useClearPlayerHistory(): () => void {
  return useCallback(() => playerHistory.clear(), []);
}
