import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchPlayerCatalog } from '../api/player';
import { latestByQuiz } from '../lib/player-history';
import { queryKeys } from './query-keys';
import { usePlayerHistory } from './use-player-history';

/**
 * `GET /player/catalog` — каталог плеера (Этап 11).
 *
 * Каталог приходит одним запросом: темы, их пять форматов и счётчики уже
 * собраны на сервере. Прогресс «Пройден» добавляется из локальной истории.
 */
export function usePlayerCatalog() {
  const query = useQuery({
    queryKey: queryKeys.player.catalog,
    queryFn: fetchPlayerCatalog,
  });

  const history = usePlayerHistory();
  const progressByQuiz = useMemo(() => latestByQuiz(history), [history]);

  return { ...query, progressByQuiz };
}
