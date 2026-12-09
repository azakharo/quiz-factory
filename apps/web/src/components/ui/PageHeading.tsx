import type { FC } from 'react';

interface PageHeadingProps {
  title: string;
  description: string;
}

/** Заголовок страницы: единственный крупный текстовый уровень в рабочей зоне. */
export const PageHeading: FC<PageHeadingProps> = ({ title, description }) => (
  <header className="max-w-[64ch]">
    <h1 className="font-display text-[26px] leading-[1.15] md:text-[30px]">{title}</h1>
    <p className="mt-2.5 text-[14px] leading-relaxed text-ink/70">{description}</p>
  </header>
);
