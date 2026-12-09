import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateAdaptationInput } from '@quiz-factory/shared';
import {
  fetchAdaptationLogs,
  fetchAdaptationProfile,
  updateAdaptationProfile,
} from '../api/adaptation';
import { queryKeys } from './query-keys';

/** Профиль адаптации редактора и журнал изменений (Этап 8, PRD §4.6). */

export function useAdaptationProfile() {
  return useQuery({
    queryKey: queryKeys.adaptation.profile,
    queryFn: fetchAdaptationProfile,
  });
}

export function useUpdateAdaptation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateAdaptationInput) => updateAdaptationProfile(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adaptation.profile });
      await queryClient.invalidateQueries({ queryKey: ['adaptation', 'logs'] });
    },
  });
}

export function useAdaptationLogs(limit = 50) {
  return useQuery({
    queryKey: queryKeys.adaptation.logs(limit),
    queryFn: () => fetchAdaptationLogs(limit),
  });
}
