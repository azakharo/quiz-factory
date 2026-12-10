import { useState, type FC } from 'react';
import { toApiError } from '../../../api/http';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { Tabs } from '../../../components/ui/Tabs';
import { useAdaptationLogs, useAdaptationProfile } from '../../../hooks';
import { cn } from '../../../lib/cn';
import { AdaptationForm } from '../components/AdaptationForm';
import { AdaptationLogTimeline } from '../components/AdaptationLogTimeline';
import { AdaptationSkeleton } from '../components/AdaptationSkeleton';

const LOG_LIMIT = 30;

/**
 * `/studio/adaptation` — профиль редакции и журнал его изменений (PRD §4.6).
 *
 * Параметры и история стоят рядом: свежая запись в журнале объясняет, почему
 * следующая генерация изменилась. На узком экране это две вкладки.
 */
export const AdaptationPage: FC = () => {
  const profileQuery = useAdaptationProfile();
  const logsQuery = useAdaptationLogs(LOG_LIMIT);

  const [tab, setTab] = useState<'params' | 'log'>('params');

  const profile = profileQuery.data;
  const logs = logsQuery.data ?? [];

  return (
    <>
      <PageHeading
        title="Адаптация"
        description="Профиль редакции, который применяется к каждой следующей генерации опросников. Изменения параметров сохраняются в журнал."
      />

      {profileQuery.isPending ? <AdaptationSkeleton /> : null}

      {profileQuery.isError ? (
        <ErrorState
          className="mt-6"
          title="Не удалось загрузить профиль адаптации"
          message={toApiError(profileQuery.error).message}
          onRetry={() => void profileQuery.refetch()}
          isRetrying={profileQuery.isFetching}
        />
      ) : null}

      {profile ? (
        <>
          <div className="mt-6 xl:hidden">
            <Tabs
              ariaLabel="Разделы адаптации"
              activeId={tab}
              onChange={(nextId) => setTab(nextId === 'log' ? 'log' : 'params')}
              items={[
                { id: 'params', label: 'Параметры' },
                { id: 'log', label: 'История изменений', count: logs.length },
              ]}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 xl:mt-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className={cn('min-w-0', tab === 'params' ? 'block' : 'hidden', 'xl:block')}>
              <AdaptationForm profile={profile} />
            </div>

            <div className={cn('min-w-0', tab === 'log' ? 'block' : 'hidden', 'xl:block')}>
              {logsQuery.isError ? (
                <Notice tone="alert" className="mb-3">
                  История не загрузилась: {toApiError(logsQuery.error).message}
                </Notice>
              ) : null}
              <AdaptationLogTimeline logs={logs} />
            </div>
          </div>
        </>
      ) : null}
    </>
  );
};
