import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { buttonClass } from '../../../components/ui/Button';
import { EvidenceSheet } from '../../../components/ui/EvidenceSheet';
import { Meter } from '../../../components/ui/Meter';
import { SourceLink } from '../../../components/ui/SourceLink';
import type { Topic } from '../../../types/models';
import { formatDateTime, formatHoursAgo, formatNumber } from '../lib/format';

interface TopicEvidenceProps {
  topic: Topic;
}

/**
 * Прикреплённое основание выбранной темы: из чего сложилась оценка.
 * Значения выводятся как поля, без пересказа их словами.
 */
export const TopicEvidence: FC<TopicEvidenceProps> = ({ topic }) => (
  <EvidenceSheet
    title="Расчёт популярности"
    aside={<span className="font-display text-[18px] leading-none text-ink">{topic.trendScore}</span>}
    className="xl:sticky xl:top-8 xl:self-start"
  >
    <p className="text-[13.5px] font-semibold leading-snug">{topic.title}</p>

    <Meter value={topic.trendScore} label="Trend score" className="mt-3" />

    <dl className="mt-4 grid grid-cols-[116px_minmax(0,1fr)] gap-y-2 text-[13px] leading-snug">
      <dt className="text-ink/60">Источник</dt>
      <dd className="min-w-0 break-words">{topic.source}</dd>

      <dt className="text-ink/60">Опубликовано</dt>
      <dd>{formatHoursAgo(topic.hoursAgo)}</dd>

      <dt className="text-ink/60">Собрано</dt>
      <dd>{formatDateTime(topic.discoveredAt)}</dd>

      <dt className="text-ink/60">Голоса</dt>
      <dd>{formatNumber(topic.upvotes)}</dd>

      <dt className="text-ink/60">Комментарии</dt>
      <dd>{formatNumber(topic.comments)}</dd>
    </dl>

    <p className="mt-4 whitespace-pre-line break-words bg-well px-3 py-2.5 text-[13px] leading-relaxed text-ink/80">
      {topic.popularityExplanation}
    </p>

    <div className="mt-4 flex flex-col items-start gap-2.5 border-t border-line pt-3">
      <SourceLink href={topic.postUrl} label="Открыть публикацию" />
      <Link to={paths.studio.topic(topic.id)} className={buttonClass('quiet', 'sm')}>
        Открыть материалы
      </Link>
    </div>
  </EvidenceSheet>
);
