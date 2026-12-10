import type { AttemptResultDto } from '@quiz-factory/shared';

/**
 * Локальная история прохождений игрока (Этап 11).
 *
 * У попыток в БД нет владельца, поэтому прогресс «Пройден» живёт только в
 * браузере. Хранилище вынесено за интерфейс `HistoryStorage`, чтобы его можно
 * было подменить в тестах и пережить недоступный `localStorage`
 * (приватный режим, запрет куки): тогда прогресс просто не показывается.
 */

export const PLAYER_HISTORY_KEY = 'quiz-factory:player-history:v1';
export const PLAYER_HISTORY_LIMIT = 100;

export interface StoredAttempt {
  attemptId: string;
  quizId: string;
  completedAt: string;
  result: AttemptResultDto;
}

export interface HistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface HistoryStore {
  /** Снимок истории: новые сверху. Ссылка стабильна, пока данные не менялись. */
  read(): readonly StoredAttempt[];
  subscribe(listener: () => void): () => void;
  /** Записывает попытку, заменяя прежнюю с тем же `attemptId`. */
  record(entry: StoredAttempt): void;
  clear(): void;
}

const NO_ATTEMPTS: readonly StoredAttempt[] = Object.freeze([]);

export function resolveBrowserStorage(): HistoryStorage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function timestamp(iso: string): number {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? 0 : value;
}

/** Новые попытки выше: история всегда читается в одном порядке. */
function byRecent(a: StoredAttempt, b: StoredAttempt): number {
  return timestamp(b.completedAt) - timestamp(a.completedAt);
}

function isStoredAttempt(value: unknown): value is StoredAttempt {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<StoredAttempt>;
  return (
    typeof candidate.attemptId === 'string' &&
    typeof candidate.quizId === 'string' &&
    typeof candidate.completedAt === 'string' &&
    typeof candidate.result === 'object' &&
    candidate.result !== null &&
    (candidate.result.type === 'score' || candidate.result.type === 'archetype')
  );
}

export function createHistoryStore(storage: HistoryStorage | null): HistoryStore {
  let snapshot: readonly StoredAttempt[] = NO_ATTEMPTS;
  let loaded = false;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of listeners) listener();
  };

  const readStorage = (): readonly StoredAttempt[] => {
    if (!storage) return NO_ATTEMPTS;
    try {
      const raw = storage.getItem(PLAYER_HISTORY_KEY);
      if (!raw) return NO_ATTEMPTS;

      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return NO_ATTEMPTS;

      const payload = parsed as { version?: unknown; attempts?: unknown };
      if (payload.version !== 1 || !Array.isArray(payload.attempts)) return NO_ATTEMPTS;

      return payload.attempts.filter(isStoredAttempt).sort(byRecent);
    } catch {
      return NO_ATTEMPTS;
    }
  };

  const getSnapshot = (): readonly StoredAttempt[] => {
    if (!loaded) {
      snapshot = readStorage();
      loaded = true;
    }
    return snapshot;
  };

  const persist = (attempts: readonly StoredAttempt[]): void => {
    if (!storage) return;
    try {
      storage.setItem(PLAYER_HISTORY_KEY, JSON.stringify({ version: 1, attempts }));
    } catch {
      // Переполнение квоты или приватный режим: прогресс остаётся в памяти вкладки.
    }
  };

  return {
    read: getSnapshot,

    subscribe(listener) {
      listeners.add(listener);

      const onStorage = (event: StorageEvent): void => {
        if (event.key !== null && event.key !== PLAYER_HISTORY_KEY) return;
        loaded = false;
        snapshot = readStorage();
        loaded = true;
        emit();
      };

      if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);

      return () => {
        listeners.delete(listener);
        if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
      };
    },

    record(entry) {
      const current = getSnapshot();
      const next = [entry, ...current.filter((item) => item.attemptId !== entry.attemptId)]
        .sort(byRecent)
        .slice(0, PLAYER_HISTORY_LIMIT);

      snapshot = next;
      loaded = true;
      persist(next);
      emit();
    },

    clear() {
      snapshot = NO_ATTEMPTS;
      loaded = true;
      if (storage) {
        try {
          storage.removeItem(PLAYER_HISTORY_KEY);
        } catch {
          // Ничего не делаем: истории в памяти уже нет.
        }
      }
      emit();
    },
  };
}

/** Хранилище текущей вкладки; при недоступном `localStorage` — пустое. */
export const playerHistory = createHistoryStore(resolveBrowserStorage());

/** Последняя попытка по опроснику (история отсортирована по времени). */
export function lastAttemptFor(
  history: readonly StoredAttempt[],
  quizId: string,
): StoredAttempt | null {
  return history.find((item) => item.quizId === quizId) ?? null;
}

/** Последняя попытка по каждому опроснику — для плиток каталога. */
export function latestByQuiz(
  history: readonly StoredAttempt[],
): ReadonlyMap<string, StoredAttempt> {
  const map = new Map<string, StoredAttempt>();
  for (const item of history) {
    if (!map.has(item.quizId)) map.set(item.quizId, item);
  }
  return map;
}

/** Идентификаторы пройденных опросников. */
export function passedQuizIds(history: readonly StoredAttempt[]): ReadonlySet<string> {
  return new Set(history.map((item) => item.quizId));
}
