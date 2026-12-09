import { describe, it, expect } from 'vitest';
import type { QuizStatus } from '../../db/schema.js';
import { canTransitionQuizStatus } from './transitions.js';

/** Юнит-тесты жизненного цикла опросника (Этап 6). */

describe('canTransitionQuizStatus', () => {
  it('разрешает forward-переходы draft → in_review → ready', () => {
    expect(canTransitionQuizStatus('draft', 'in_review')).toBe(true);
    expect(canTransitionQuizStatus('in_review', 'ready')).toBe(true);
  });

  it('разрешает вернуть на доработку', () => {
    expect(canTransitionQuizStatus('in_review', 'draft')).toBe(true);
    expect(canTransitionQuizStatus('ready', 'in_review')).toBe(true);
  });

  it('запрещает перескок draft → ready', () => {
    expect(canTransitionQuizStatus('draft', 'ready')).toBe(false);
  });

  it('запрещает выход из generating/error через редакторский статус', () => {
    const from: QuizStatus[] = ['generating', 'error'];
    for (const status of from) {
      expect(canTransitionQuizStatus(status, 'ready')).toBe(false);
    }
  });

  it('совпадающий статус — no-op', () => {
    expect(canTransitionQuizStatus('in_review', 'in_review')).toBe(true);
  });
});
