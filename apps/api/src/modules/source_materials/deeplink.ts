/**
 * Deeplink на фрагмент первоисточника (Text Fragments, `#:~:text=`).
 *
 * Браузер сам находит и подсвечивает переданный текст, поэтому редактор
 * попадает в статью прямо на цитату, а не ищет её вручную. Цель — цитата
 * вопроса, если она дословно есть в исходном абзаце; иначе — начало абзаца.
 *
 * Поддержка: Chromium, Safari 16.4+. Не поддерживающие браузеры (Firefox)
 * просто открывают статью сверху — ссылка остаётся рабочей.
 *
 * Считается один раз при сохранении вопроса (`questions.source_deeplink`).
 */

/** Предел длины текстового фрагмента: длиннее — браузеры матчат хуже. */
const MAX_FRAGMENT_LENGTH = 120;

/** Собирает ссылку на фрагмент статьи; без текста возвращает голый URL. */
export function buildSourceDeeplink(
  sourceUrl: string,
  quote: string | null,
  materialContent: string | null,
): string {
  const base = stripHash(sourceUrl);
  const content = normalizeWhitespace(materialContent ?? '');
  if (!content) return base;

  const quoteText = normalizeWhitespace(quote ?? '');
  const target = quoteText && content.includes(quoteText) ? quoteText : content;
  return `${base}#:~:text=${encodeURIComponent(excerpt(target))}`;
}

/** Убирает уже существующий hash (utm/hash статьи не должны дублироваться). */
function stripHash(url: string): string {
  const hashIndex = url.indexOf('#');
  return hashIndex === -1 ? url : url.slice(0, hashIndex);
}

/** Текст с коллапсированными пробелами: так же он выглядит в DOM статьи. */
export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Обрезает фрагмент по границе слова. Text Fragments матчат подстроку,
 * поэтому «полуслово» на конце ломает совпадение.
 */
function excerpt(text: string): string {
  if (text.length <= MAX_FRAGMENT_LENGTH) return text;
  const cut = text.slice(0, MAX_FRAGMENT_LENGTH);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
}
