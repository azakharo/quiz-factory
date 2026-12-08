import { describe, it, expect } from 'vitest';
import { calcTrendScore, hoursSince } from './trend-score.js';

describe('calcTrendScore (ADR §3.1 формула)', () => {
  it('считает по формуле (Up*0.6 + Comments*1.5)/max(1,h)*k', () => {
    // up=100, comments=10, h=5 → (60 + 15)/5 = 15 → round=15
    expect(calcTrendScore(100, 10, 5)).toBe(15);
  });

  it('ограничивает сверху 100', () => {
    // (10000*0.6 + 5000*1.5)/1 = 6000 + 7500 = 13500 → min(100, …) = 100
    expect(calcTrendScore(10000, 5000, 1)).toBe(100);
  });

  it('не уходит в минус и отдаёт 0 при нулевых метриках', () => {
    expect(calcTrendScore(0, 0, 10)).toBe(0);
    expect(calcTrendScore(0, 0, 0)).toBe(0);
  });

  it('обрабатывает hoursAgo=0 как max(1,0)=1 (защита от деления на 0)', () => {
    // Свежий пост: h=0 → делим на 1.
    expect(calcTrendScore(60, 0, 0)).toBe(36); // 60*0.6/1 = 36
  });

  it('учитывает коэффициент k', () => {
    expect(calcTrendScore(100, 10, 5, 2)).toBe(30); // 15 * 2
  });

  it('округляет до целого', () => {
    // (50*0.6 + 3*1.5)/2 = (30 + 4.5)/2 = 17.25 → round = 17
    expect(calcTrendScore(50, 3, 2)).toBe(17);
  });
});

describe('hoursSince', () => {
  it('считает часы от timestamp в секундах', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    // 5 часов назад
    const ts = (now - 5 * 3_600_000) / 1000;
    expect(hoursSince(ts, now)).toBe(5);
  });

  it('не уходит в минус для будущих timestamp', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    const ts = (now + 3 * 3_600_000) / 1000;
    expect(hoursSince(ts, now)).toBe(0);
  });
});
