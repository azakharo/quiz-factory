import type { FC } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '../../lib/cn';
import { hostnameOf } from '../../lib/url';

interface SourceLinkProps {
  href: string;
  /** Подпись действия; по умолчанию — домен источника. */
  label?: string;
  className?: string;
}

/** Ссылка на первоисточник: подпись — понятная, домен — в ней же. */
export const SourceLink: FC<SourceLinkProps> = ({ href, label, className }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer noopener"
    className={cn(
      'inline-flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-accent underline-offset-4 hover:underline',
      className,
    )}
  >
    <span className="min-w-0 break-all">{label ?? hostnameOf(href)}</span>
    <ExternalLink size={14} strokeWidth={1.5} aria-hidden className="shrink-0" />
  </a>
);
