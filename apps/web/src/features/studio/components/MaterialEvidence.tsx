import { useEffect, useState, type FC } from 'react';
import { EvidenceSheet } from '../../../components/ui/EvidenceSheet';
import { SourceLink } from '../../../components/ui/SourceLink';
import type { SourceMaterial } from '../../../types/models';
import { formatDateTime } from '../lib/format';

interface MaterialEvidenceProps {
  material: SourceMaterial;
}

/** Основание выбранного материала: полный фрагмент или изображение с правами. */
export const MaterialEvidence: FC<MaterialEvidenceProps> = ({ material }) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [material.id]);

  const showImage = material.kind === 'image' && Boolean(material.imageUrl) && !imageFailed;

  return (
    <EvidenceSheet
      title="Материал"
      aside={material.kind === 'image' ? 'Изображение' : 'Текст'}
      className="xl:sticky xl:top-8 xl:self-start"
    >
      {material.kind === 'image' && material.imageUrl ? (
        <div className="mb-4">
          {showImage ? (
            <img
              src={material.imageUrl}
              alt={material.content}
              className="max-h-[280px] w-full border border-line bg-well object-contain"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <p className="border border-dashed border-line-strong bg-well px-3 py-6 text-[13px] leading-relaxed text-ink/60">
              Изображение недоступно по адресу материала.
            </p>
          )}
        </div>
      ) : (
        <p className="mb-4 whitespace-pre-line break-words bg-well px-3 py-3 text-[13.5px] leading-relaxed">
          {material.content}
        </p>
      )}

      <dl className="grid grid-cols-[116px_minmax(0,1fr)] gap-y-2 text-[13px] leading-snug">
        <dt className="text-ink/60">Собрано</dt>
        <dd>{formatDateTime(material.createdAt)}</dd>

        <dt className="text-ink/60">Лицензия</dt>
        <dd className={material.license ? '' : 'text-ink/50'}>
          {material.license ?? 'Лицензия не указана'}
        </dd>
      </dl>

      <div className="mt-4 flex flex-col items-start gap-2.5 border-t border-line pt-3">
        <SourceLink href={material.sourceUrl} label="Первоисточник" />
        {material.imageUrl ? (
          <SourceLink href={material.imageUrl} label="Открыть изображение" />
        ) : null}
      </div>
    </EvidenceSheet>
  );
};
