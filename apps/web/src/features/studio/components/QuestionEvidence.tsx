import type { FC } from 'react';
import { EvidenceSheet } from '../../../components/ui/EvidenceSheet';
import { SourceLink } from '../../../components/ui/SourceLink';
import { StatusMark } from '../../../components/ui/StatusMark';
import type { Question, SourceMaterial } from '../../../types/models';
import { DIFFICULTY_LABELS } from '../lib/labels';

interface QuestionEvidenceProps {
  question: Question;
  /** Материал, на который ссылается вопрос; `null` — привязка не сохранилась. */
  material: SourceMaterial | null;
}

/**
 * Основание вопроса: цитата, первоисточник и права на изображение.
 * Стоит рядом с формой, чтобы проверка факта не требовала переходов.
 */
export const QuestionEvidence: FC<QuestionEvidenceProps> = ({ question, material }) => (
  <EvidenceSheet
    title="Источник"
    aside={
      <StatusMark tone={question.isVerified ? 'accent' : 'muted'} hollow={!question.isVerified}>
        {question.isVerified ? 'Подтверждён' : 'Не подтверждён'}
      </StatusMark>
    }
    className="2xl:sticky 2xl:top-8 2xl:self-start"
  >
    {question.sourceQuote ? (
      <blockquote className="whitespace-pre-line break-words bg-well px-3 py-3 text-[13.5px] leading-relaxed">
        {question.sourceQuote}
      </blockquote>
    ) : (
      <p className="bg-well px-3 py-3 text-[13px] leading-relaxed text-ink/55">
        Цитата отсутствует
      </p>
    )}

    <dl className="mt-4 grid grid-cols-[104px_minmax(0,1fr)] gap-y-2 text-[13px] leading-snug">
      <dt className="text-ink/60">Сложность</dt>
      <dd>{DIFFICULTY_LABELS[question.difficulty]}</dd>

      <dt className="text-ink/60">Первоисточник</dt>
      <dd className="min-w-0">
        {material ? (
          <SourceLink href={question.sourceDeeplink ?? material.sourceUrl} />
        ) : (
          <span className="text-ink/50">Не привязан</span>
        )}
      </dd>

      {question.isVerified ? (
        <>
          <dt className="text-ink/60">Защита</dt>
          <dd>Не перезаписывается при перегенерации</dd>
        </>
      ) : null}

      {question.mediaUrl ? (
        <>
          <dt className="text-ink/60">Лицензия</dt>
          <dd className={material?.license ? '' : 'text-ink/50'}>
            {material?.license ?? 'Лицензия не указана'}
          </dd>
        </>
      ) : null}
    </dl>

    {question.mediaUrl ? (
      <img
        src={question.mediaUrl}
        alt="Изображение вопроса"
        className="mt-3 max-h-[160px] w-full border border-line bg-well object-contain"
      />
    ) : null}
  </EvidenceSheet>
);
