/**
 * Расчёт Trend Score (ADR §3.1).
 *
 *   Score = min(100, round((Upvotes*0.6 + Comments*1.5) / max(1, HoursSincePost) * k))
 *
 * `upvotes` ≈ `votesCountPlus` из kek/v2 Хабра (плюс-голоса за публикацию);
 * `comments` — `commentsCount`. Формула не зависит от конкретного источника,
 * поэтому замена Reddit → Habr не потребовала её переработки.
 * Коэффициент `k` по умолчанию равен 1. Вынесен в общий модуль, чтобы
 * discovery-сервис и seed-скрипт считали score по одной формуле и не
 * расходились.
 */

/** Нормирующий множитель формулы (ADR §3.1). */
export const DEFAULT_TREND_K = 1;

/**
 * Чистая функция расчёта популярности темы.
 *
 * @param upvotes      — плюс-голоса публикации (Habr `votesCountPlus`).
 * @param comments     — число комментариев.
 * @param hoursAgo     — сколько часов назад опубликована публикация (>= 0).
 * @param k            — нормирующий коэффициент (по умолчанию 1).
 * @returns целочисленный score в диапазоне [0, 100].
 */
export function calcTrendScore(
  upvotes: number,
  comments: number,
  hoursAgo: number,
  k: number = DEFAULT_TREND_K,
): number {
  // max(1, hoursAgo) защищает от деления на ноль для свежих публикаций (ADR §3.1).
  const denominator = Math.max(1, hoursAgo);
  const raw = ((upvotes * 0.6 + comments * 1.5) / denominator) * k;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/**
 * Время с момента публикации в часах.
 *
 * kek/v2 отдаёт `timePublished` (ISO), которое конвертируется в Unix-секунды
 * на стороне клиента (`createdUtc`). Для удобства расчёта hoursAgo
 * (тема хранит целочисленные часы) используется эта утилита.
 */
export function hoursSince(timestampSeconds: number, nowMs: number = Date.now()): number {
  const ageMs = nowMs - timestampSeconds * 1000;
  return Math.max(0, Math.round(ageMs / 3_600_000));
}
