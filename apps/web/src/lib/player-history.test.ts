import { describe, expect, it } from 'vitest';
import {
  createHistoryStore,
  lastAttemptFor,
  latestByQuiz,
  passedQuizIds,
  PLAYER_HISTORY_KEY,
  PLAYER_HISTORY_LIMIT,
  type HistoryStorage,
  type StoredAttempt,
} from './player-history';

/** Тесты локальной истории игрока (Этап 11). DOM не нужен: адаптер подменён. */

class MemoryStorage implements HistoryStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function attempt(overrides: Partial<StoredAttempt> = {}): StoredAttempt {
  return {
    attemptId: 'a1',
    quizId: 'q1',
    completedAt: '2026-12-10T07:00:00.000Z',
    result: { type: 'score', correct: 4, total: 5, percentage: 80 },
    ...overrides,
  };
}

describe('player history store', () => {
  it('записывает попытку и отдаёт новые сверху', () => {
    const store = createHistoryStore(new MemoryStorage());

    store.record(attempt({ attemptId: 'old', completedAt: '2026-12-10T06:00:00.000Z' }));
    store.record(attempt({ attemptId: 'new', completedAt: '2026-12-10T08:00:00.000Z' }));

    expect(store.read().map((item) => item.attemptId)).toEqual(['new', 'old']);
  });

  it('заменяет запись с тем же attemptId, а не дублирует её', () => {
    const store = createHistoryStore(new MemoryStorage());

    store.record(
      attempt({
        attemptId: 'same',
        result: { type: 'score', correct: 2, total: 5, percentage: 40 },
      }),
    );
    store.record(
      attempt({
        attemptId: 'same',
        result: { type: 'score', correct: 4, total: 5, percentage: 80 },
      }),
    );

    expect(store.read()).toHaveLength(1);
    expect(store.read()[0]?.result).toEqual({
      type: 'score',
      correct: 4,
      total: 5,
      percentage: 80,
    });
  });

  it('обрезает историю до лимита', () => {
    const store = createHistoryStore(new MemoryStorage());

    for (let index = 0; index < PLAYER_HISTORY_LIMIT + 5; index += 1) {
      store.record(
        attempt({
          attemptId: `a${index}`,
          completedAt: new Date(Date.UTC(2026, 11, 10, 0, index)).toISOString(),
        }),
      );
    }

    expect(store.read()).toHaveLength(PLAYER_HISTORY_LIMIT);
    expect(store.read()[0]?.attemptId).toBe(`a${PLAYER_HISTORY_LIMIT + 4}`);
  });

  it('игнорирует битый JSON и чужую версию формата', () => {
    const storage = new MemoryStorage();
    storage.setItem(PLAYER_HISTORY_KEY, '{ not json');
    expect(createHistoryStore(storage).read()).toEqual([]);

    storage.setItem(PLAYER_HISTORY_KEY, JSON.stringify({ version: 2, attempts: [attempt()] }));
    expect(createHistoryStore(storage).read()).toEqual([]);
  });

  it('отбрасывает неполные записи', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      PLAYER_HISTORY_KEY,
      JSON.stringify({ version: 1, attempts: [attempt(), { attemptId: 'broken' }] }),
    );

    expect(createHistoryStore(storage).read()).toHaveLength(1);
  });

  it('очищает историю и хранилище', () => {
    const storage = new MemoryStorage();
    const store = createHistoryStore(storage);
    store.record(attempt());

    store.clear();

    expect(store.read()).toEqual([]);
    expect(storage.getItem(PLAYER_HISTORY_KEY)).toBeNull();
  });

  it('работает без доступного localStorage', () => {
    const store = createHistoryStore(null);
    store.record(attempt());

    expect(store.read()).toHaveLength(1);
    store.clear();
    expect(store.read()).toEqual([]);
  });

  it('уведомляет подписчиков и отписывает их', () => {
    const store = createHistoryStore(new MemoryStorage());
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });

    store.record(attempt());
    expect(calls).toBe(1);

    unsubscribe();
    store.record(attempt({ attemptId: 'a2' }));
    expect(calls).toBe(1);
  });
});

describe('player history selectors', () => {
  const history: StoredAttempt[] = [
    attempt({ attemptId: 'q1-latest', quizId: 'q1', completedAt: '2026-12-10T08:00:00.000Z' }),
    attempt({ attemptId: 'q1-earlier', quizId: 'q1', completedAt: '2026-12-10T05:00:00.000Z' }),
    attempt({
      attemptId: 'q2',
      quizId: 'q2',
      completedAt: '2026-12-10T06:00:00.000Z',
      result: { type: 'archetype', archetype: 'Скептик', weights: { skeptic: 3 } },
    }),
  ];

  it('находит последнюю попытку опросника', () => {
    expect(lastAttemptFor(history, 'q1')?.attemptId).toBe('q1-latest');
    expect(lastAttemptFor(history, 'missing')).toBeNull();
  });

  it('строит карту последних попыток', () => {
    const map = latestByQuiz(history);
    expect(map.get('q1')?.attemptId).toBe('q1-latest');
    expect(map.get('q2')?.result.type).toBe('archetype');
    expect(map.size).toBe(2);
  });

  it('собирает пройденные опросники', () => {
    expect([...passedQuizIds(history)].sort()).toEqual(['q1', 'q2']);
  });
});
