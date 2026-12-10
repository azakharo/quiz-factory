import { useEffect, useMemo, useState, type FC } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toApiError } from '../../../api/http';
import { paths } from '../../../app/paths';
import { buttonClass } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Meter } from '../../../components/ui/Meter';
import { PageHeading } from '../../../components/ui/PageHeading';
import { SourceLink } from '../../../components/ui/SourceLink';
import { Tabs } from '../../../components/ui/Tabs';
import { Toolbar } from '../../../components/ui/Toolbar';
import {
  useCreateTopicQuizzes,
  useTopic,
  useTopicMaterials,
  useTopicQuizzes,
} from '../../../hooks';
import type { SourceMaterial } from '../../../types/models';
import { LaunchQuizzesAction } from '../components/LaunchQuizzesAction';
import { MaterialEvidence } from '../components/MaterialEvidence';
import { MaterialsLedger } from '../components/MaterialsLedger';
import { formatHoursAgo, plural } from '../lib/format';

/**
 * `/studio/topics/:topicId` — фактура темы и запуск генерации (PRD §4.1–4.2).
 *
 * Слева ведомость материалов, справа основание выбранного фрагмента: цитата
 * или изображение вместе с лицензией и ссылкой на первоисточник.
 */
export const TopicMaterialsPage: FC = () => {
  const { topicId } = useParams<{ topicId: string }>();
  const navigate = useNavigate();

  const topicQuery = useTopic(topicId);
  const materialsQuery = useTopicMaterials(topicId);
  const quizzesQuery = useTopicQuizzes(topicId);
  const createQuizzes = useCreateTopicQuizzes(topicId ?? '');

  const [kind, setKind] = useState<SourceMaterial['kind']>('text');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);

  const materials = materialsQuery.data ?? [];
  const textCount = materials.filter((material) => material.kind === 'text').length;
  const imageCount = materials.filter((material) => material.kind === 'image').length;

  const visibleMaterials = useMemo(
    () => materials.filter((material) => material.kind === kind),
    [materials, kind],
  );

  useEffect(() => {
    setSelectedMaterialId((current) =>
      current && visibleMaterials.some((material) => material.id === current)
        ? current
        : (visibleMaterials[0]?.id ?? null),
    );
  }, [visibleMaterials]);

  const selectedMaterial =
    visibleMaterials.find((material) => material.id === selectedMaterialId) ?? null;

  const topic = topicQuery.data;

  const handleCreate = () => {
    if (!topicId) return;
    createQuizzes.mutate(undefined, {
      onSuccess: () => navigate(paths.studio.topicQuizzes(topicId)),
    });
  };

  if (!topicId) {
    return (
      <ErrorState
        title="Тема не выбрана"
        message="Адрес страницы не содержит идентификатор темы."
        onRetry={() => navigate(paths.studio.topics)}
        retryLabel="К темам"
      />
    );
  }

  return (
    <>
      <PageHeading
        back={{ label: 'К темам', to: paths.studio.topics }}
        title={topic?.title ?? 'Материалы темы'}
        description="Текстовые фрагменты и изображения, собранные по теме, со ссылками на первоисточники и указанием лицензий."
        aside={
          topic ? (
            <div className="flex flex-col items-start gap-2 md:items-end">
              <span className="text-[13px] leading-none text-ink/60">
                {`${topic.source}, ${formatHoursAgo(topic.hoursAgo)}`}
              </span>
              <Meter value={topic.trendScore} label="Trend score" />
            </div>
          ) : undefined
        }
      />

      <div className="mt-6">
        <Toolbar meta={`Материалов: ${plural(materials.length, 'запись', 'записи', 'записей')}`}>
          <LaunchQuizzesAction
            quizzes={quizzesQuery.data}
            materialCount={materials.length}
            topicId={topicId}
            isCreating={createQuizzes.isPending}
            errorMessage={createQuizzes.error ? toApiError(createQuizzes.error).message : undefined}
            onCreate={handleCreate}
          />
        </Toolbar>
      </div>

      {topicQuery.isError ? (
        <ErrorState
          className="mt-6"
          title="Не удалось загрузить тему"
          message={toApiError(topicQuery.error).message}
          onRetry={() => void topicQuery.refetch()}
          isRetrying={topicQuery.isFetching}
        />
      ) : null}

      {materialsQuery.isError ? (
        <ErrorState
          className="mt-6"
          title="Не удалось загрузить материалы"
          message={toApiError(materialsQuery.error).message}
          onRetry={() => void materialsQuery.refetch()}
          isRetrying={materialsQuery.isFetching}
        />
      ) : null}

      {!materialsQuery.isPending && !materialsQuery.isError && materials.length === 0 ? (
        <EmptyState
          className="mt-6"
          title="Материалы ещё не собраны"
          description="Материалы собираются вместе с темой. Вернитесь к списку тем и обновите его."
          action={
            <Link to={paths.studio.topics} className={buttonClass('quiet', 'sm')}>
              К темам
            </Link>
          }
        />
      ) : null}

      {materials.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0">
            <Tabs
              ariaLabel="Тип материала"
              activeId={kind}
              onChange={(nextId) => setKind(nextId === 'image' ? 'image' : 'text')}
              items={[
                { id: 'text', label: 'Тексты', count: textCount },
                { id: 'image', label: 'Изображения', count: imageCount },
              ]}
            />

            <div className="mt-3">
              {visibleMaterials.length > 0 ? (
                <MaterialsLedger
                  materials={visibleMaterials}
                  selectedMaterialId={selectedMaterialId}
                  onSelect={setSelectedMaterialId}
                />
              ) : (
                <EmptyState
                  title={kind === 'text' ? 'Текстовых фрагментов нет' : 'Изображений нет'}
                  description="Собранные материалы этого типа отсутствуют. Обновите тему в списке тем, чтобы собрать фактуру заново."
                  action={
                    <Link to={paths.studio.topics} className={buttonClass('quiet', 'sm')}>
                      К темам
                    </Link>
                  }
                />
              )}
            </div>
          </div>

          {selectedMaterial ? <MaterialEvidence material={selectedMaterial} /> : null}
        </div>
      ) : null}

      {topic ? (
        <p className="mt-8 border-t border-line pt-3">
          <SourceLink href={topic.postUrl} label="Открыть публикацию целиком" />
        </p>
      ) : null}
    </>
  );
};
