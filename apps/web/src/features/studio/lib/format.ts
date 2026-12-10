import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { hostnameOf, truncate } from '../../../lib/url';

export { hostnameOf, truncate };

/**
 * Форматирование значений для студии.
 *
 * Все величины приходят готовыми с backend (`hoursAgo`, `trendScore`) —
 * производные от времени значения здесь не пересчитываются.
 */

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value);
}

export function formatDateTime(value: Date): string {
  return format(value, 'dd.MM.yyyy, HH:mm', { locale: ru });
}

export function formatDate(value: Date): string {
  return format(value, 'dd.MM.yyyy', { locale: ru });
}

export function formatHoursAgo(hours: number): string {
  if (hours <= 0) return 'меньше часа назад';
  if (hours === 1) return '1 час назад';
  if (hours < 5) return `${hours} часа назад`;
  if (hours < 21) return `${hours} часов назад`;
  return `${hours} ч назад`;
}

/** Русское склонение: `plural(5, 'тема', 'темы', 'тем')`. */
export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod100 >= 11 && mod100 <= 14) return `${count} ${many}`;
  if (mod10 === 1) return `${count} ${one}`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} ${few}`;
  return `${count} ${many}`;
}
