/** Работа с внешними адресами источников. */

/** Домен без `www.` для подписи ссылки; нераспознанный адрес возвращается как есть. */
export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Обрезка текста по границе слова с многоточием. */
export function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text;
}
