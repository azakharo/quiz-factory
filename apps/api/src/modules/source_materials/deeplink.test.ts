import { describe, expect, it } from 'vitest';
import { buildSourceDeeplink, normalizeWhitespace } from './deeplink.js';

const URL = 'https://habr.com/ru/articles/123456/';

describe('buildSourceDeeplink', () => {
  it('якорит дословную цитату, найденную в материале', () => {
    const link = buildSourceDeeplink(
      URL,
      'опубликованный в 1965 году',
      'Роман «Дюна», опубликованный в 1965 году, стал культовым.',
    );
    expect(link).toBe(`${URL}#:~:text=${encodeURIComponent('опубликованный в 1965 году')}`);
  });

  it('fallback на начало абзаца, если цитата пересказана', () => {
    const content = 'Фрэнк Герберт завершил роман в 1965 году после долгих исследований.';
    const link = buildSourceDeeplink(URL, 'Герберт закончил книгу в 1965', content);
    expect(link).toBe(`${URL}#:~:text=${encodeURIComponent(content)}`);
  });

  it('обрезает длинный текст по границе слова', () => {
    const content = `${'слово '.repeat(40)}конец`;
    const link = buildSourceDeeplink(URL, null, content);
    const fragment = decodeURIComponent(link.split('#:~:text=')[1] ?? '');
    expect(fragment.length).toBeLessThanOrEqual(120);
    expect(fragment.endsWith('слово')).toBe(true);
  });

  it('без текста возвращает голый URL', () => {
    expect(buildSourceDeeplink(URL, null, null)).toBe(URL);
    expect(buildSourceDeeplink(URL, 'цитата', '   ')).toBe(URL);
  });

  it('убирает существующий hash и нормализует пробелы', () => {
    const link = buildSourceDeeplink(`${URL}#comments`, 'два  слова', 'раз два\n\nслова');
    expect(link).toBe(`${URL}#:~:text=${encodeURIComponent('два слова')}`);
  });

  it('кодирует спецсимволы и кириллицу', () => {
    const link = buildSourceDeeplink(URL, null, 'A & B «тест»');
    expect(link).toBe(`${URL}#:~:text=${encodeURIComponent('A & B «тест»')}`);
    expect(link).not.toContain(' ');
    expect(link).not.toContain('«');
  });
});

describe('normalizeWhitespace', () => {
  it('схлопывает пробелы и обрезает края', () => {
    expect(normalizeWhitespace('  a\n\tb  ')).toBe('a b');
  });
});
