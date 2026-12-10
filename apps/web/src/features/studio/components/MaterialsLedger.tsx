import type { FC } from 'react';
import { cn } from '../../../lib/cn';
import type { SourceMaterial } from '../../../types/models';
import { formatDate, hostnameOf } from '../lib/format';

interface MaterialsLedgerProps {
  materials: readonly SourceMaterial[];
  selectedMaterialId: string | null;
  onSelect: (materialId: string) => void;
}

/**
 * Ведомость собранной фактуры. Строка целиком — кнопка выбора: основание
 * справа меняется без перехода на другую страницу.
 */
export const MaterialsLedger: FC<MaterialsLedgerProps> = ({
  materials,
  selectedMaterialId,
  onSelect,
}) => (
  <ul aria-label="Материалы темы" className="border-t border-line-strong">
    {materials.map((material, index) => {
      const selected = material.id === selectedMaterialId;

      return (
        <li key={material.id} className="border-b border-line">
          <button
            type="button"
            onClick={() => onSelect(material.id)}
            aria-current={selected ? 'true' : undefined}
            className={cn(
              'relative flex w-full items-start gap-3 py-3 pl-3 pr-2 text-left transition-colors',
              selected ? 'bg-well' : 'hover:bg-well/60',
            )}
          >
            {selected ? (
              <span aria-hidden className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 bg-accent" />
            ) : null}

            <span className="w-4 shrink-0 pt-0.5 font-display text-[13px] leading-none text-ink/45">
              {index + 1}
            </span>

            {material.kind === 'image' && material.imageUrl ? (
              <img
                src={material.imageUrl}
                alt=""
                loading="lazy"
                className="h-10 w-10 shrink-0 border border-line object-cover"
              />
            ) : null}

            <span className="min-w-0 flex-1">
              <span className="line-clamp-3 text-[13.5px] leading-snug">{material.content}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-none text-ink/60">
                <span className="font-mono text-[12px] text-ink/45">
                  {hostnameOf(material.sourceUrl)}
                </span>
                <span>{formatDate(material.createdAt)}</span>
                {material.license ? (
                  <span className="text-ink/70">Лицензия: {material.license}</span>
                ) : null}
              </span>
            </span>
          </button>
        </li>
      );
    })}
  </ul>
);
