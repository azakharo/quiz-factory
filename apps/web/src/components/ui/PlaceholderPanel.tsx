import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export interface PlaceholderLink {
  label: string;
  to: string;
}

interface PlaceholderPanelProps {
  /** Маршрут страницы — чтобы заглушка была привязана к реальному адресу. */
  route: string;
  /** Что именно появится на странице, по одному пункту на строку. */
  items: string[];
  /** Этап, на котором страница будет реализована. */
  note: string;
  next?: PlaceholderLink | undefined;
}

/**
 * Заглушка будущей страницы в двойной линейке (приём наборной комнаты):
 * рамка в две волосяные линии, без заливки и без центрированной иконки.
 * Внизу — этап реализации и один работающий переход, чтобы маршрут не был
 * тупиком.
 */
export const PlaceholderPanel: FC<PlaceholderPanelProps> = ({ route, items, note, next }) => (
  <section className="mt-8 border border-line p-[3px]">
    <div className="border border-line-strong px-5 py-5 md:px-6 md:py-6">
      <code className="block font-mono text-[12px] leading-none text-ink/60">{route}</code>

      <ul className="mt-4 space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5 text-[13.5px] leading-relaxed">
            <span aria-hidden className="mt-[7px] h-[5px] w-[5px] shrink-0 bg-accent" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
        <span className="text-[12px] leading-none text-ink/60">{note}</span>
        {next ? (
          <Link
            to={next.to}
            className="group inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
          >
            {next.label}
            <ArrowRight
              size={14}
              strokeWidth={2}
              aria-hidden
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        ) : null}
      </div>
    </div>
  </section>
);
