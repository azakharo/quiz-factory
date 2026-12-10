import type { FC } from 'react';
import { EvidenceSheet } from '../../../components/ui/EvidenceSheet';
import { StatusMark } from '../../../components/ui/StatusMark';
import type { AdaptationLog } from '../../../types/models';
import { formatDateTime } from '../lib/format';
import { ADAPTATION_FIELD_LABELS, LOG_REASON_LABELS } from '../lib/labels';

const EMPTY_VALUE = 'не задано';

interface AdaptationLogTimelineProps {
  logs: readonly AdaptationLog[];
}

/**
 * Журнал изменений профиля: что поменяли, было ли это ручной правкой или
 * выводом из правок вопросов, и когда. Никаких сводных выводов «как это
 * повлияло» — только сохранённые записи.
 */
export const AdaptationLogTimeline: FC<AdaptationLogTimelineProps> = ({ logs }) => (
  <EvidenceSheet title="История изменений" className="xl:sticky xl:top-8 xl:self-start">
    {logs.length === 0 ? (
      <p className="text-[13px] leading-relaxed text-ink/60">Изменений пока нет</p>
    ) : (
      <ol className="-mt-3">
        {logs.map((log) => (
          <li key={log.id} className="border-t border-line py-3">
            <p className="text-[13px] font-semibold leading-snug">
              {ADAPTATION_FIELD_LABELS[log.changedField] ?? log.changedField}
            </p>

            <dl className="mt-1.5 grid grid-cols-[48px_minmax(0,1fr)] gap-y-1 text-[13px] leading-snug">
              <dt className="text-ink/50">Было</dt>
              <dd className="line-clamp-2 break-words text-ink/60" title={log.oldValue ?? undefined}>
                {log.oldValue ?? EMPTY_VALUE}
              </dd>
              <dt className="text-ink/50">Стало</dt>
              <dd className="line-clamp-2 break-words" title={log.newValue ?? undefined}>
                {log.newValue ?? EMPTY_VALUE}
              </dd>
            </dl>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-none text-ink/55">
              <span>{formatDateTime(log.createdAt)}</span>
              <StatusMark tone={log.reason === 'auto' ? 'accent' : 'muted'}>
                {LOG_REASON_LABELS[log.reason] ?? log.reason}
              </StatusMark>
            </div>
          </li>
        ))}
      </ol>
    )}
  </EvidenceSheet>
);
