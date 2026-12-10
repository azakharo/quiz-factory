import type { FC } from 'react';
import { useRef } from 'react';
import { Maximize2 } from 'lucide-react';

interface MediaFrameProps {
  src: string;
  alt: string;
}

/**
 * Изображение вопроса с просмотром в исходном размере.
 *
 * Для медиа-вопроса важно прочитать детали, поэтому увеличение открывается
 * нативным `<dialog>`: он сам держит фокус и закрывается по Esc.
 */
export const MediaFrame: FC<MediaFrameProps> = ({ src, alt }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <figure className="relative m-0 border border-line bg-well">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="block h-[193px] w-full object-cover lg:h-[258px]"
        />
        <button
          type="button"
          aria-label="Увеличить изображение"
          onClick={() => dialogRef.current?.showModal()}
          className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center border border-line-strong bg-surface text-ink/60 transition-colors hover:text-ink"
        >
          <Maximize2 size={14} strokeWidth={1.5} aria-hidden />
        </button>
      </figure>

      <dialog
        ref={dialogRef}
        className="m-auto max-h-[90dvh] w-[min(960px,calc(100vw-2rem))] overflow-auto border border-line bg-surface p-0 text-ink shadow-sheet backdrop:bg-ink/60"
      >
        <form method="dialog" className="flex justify-end border-b border-line px-3 py-2">
          <button type="submit" className="text-[13px] leading-none text-ink/60 hover:text-ink">
            Закрыть
          </button>
        </form>
        <img src={src} alt={alt} className="block h-auto w-full" />
      </dialog>
    </>
  );
};
