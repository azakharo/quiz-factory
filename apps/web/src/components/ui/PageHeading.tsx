import type { FC, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface PageHeadingProps {
  title: string;
  description: string;
  /** Возврат к родительскому списку для вложенных страниц. */
  back?: { label: string; to: string };
  /** Правый блок заголовка: счётчики, статус, основное действие области. */
  aside?: ReactNode;
}

/** Заголовок страницы: единственный крупный текстовый уровень в рабочей зоне. */
export const PageHeading: FC<PageHeadingProps> = ({ title, description, back, aside }) => (
  <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
    <div className="max-w-[64ch]">
      {back ? (
        <Link
          to={back.to}
          className="mb-2 inline-flex items-center gap-1.5 text-[13px] leading-none text-ink/60 transition-colors hover:text-ink"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <h1 className="font-display text-[26px] leading-[1.15] md:text-[30px]">{title}</h1>
      <p className="mt-2.5 text-[14px] leading-relaxed text-ink/70">{description}</p>
    </div>
    {aside ? <div className="shrink-0 md:pt-1">{aside}</div> : null}
  </header>
);
