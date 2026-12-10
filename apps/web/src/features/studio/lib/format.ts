/**
 * Форматирование значений для студии.
 *
 * Реализация общая с плеером (`src/lib/format.ts`); здесь — реэкспорт,
 * чтобы существующие импорты студии не менялись.
 */
export {
  formatDate,
  formatDateTime,
  formatHoursAgo,
  formatNumber,
  hostnameOf,
  plural,
  truncate,
} from '../../../lib/format';
