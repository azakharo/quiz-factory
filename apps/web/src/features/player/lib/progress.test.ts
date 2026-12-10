import { describe, expect, it } from 'vitest';
import type { StoredAttempt } from '../../../lib/player-history';
import { progressLabel } from './progress';

function attempt(result: StoredAttempt['result']): StoredAttempt {
  return {
    attemptId: 'a1',
    quizId: 'q1',
    completedAt: '2026-12-10T07:00:00.000Z',
    result,
  };
}

describe('progressLabel', () => {
  it('показывает процент последней попытки', () => {
    expect(progressLabel(attempt({ type: 'score', correct: 4, total: 5, percentage: 80 }))).toBe(
      '80%',
    );
  });

  it('показывает архетип для личностного теста', () => {
    expect(
      progressLabel(attempt({ type: 'archetype', archetype: 'Скептик', weights: { skeptic: 3 } })),
    ).toBe('Скептик');
  });

  it('возвращает null, если попыток не было', () => {
    expect(progressLabel(null)).toBeNull();
    expect(progressLabel(attempt({ type: 'archetype', archetype: null, weights: {} }))).toBeNull();
  });
});
