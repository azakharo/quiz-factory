import type {
  AdaptationLogsResponseDto,
  AdaptationProfileDto,
  UpdateAdaptationInput,
} from '@quiz-factory/shared';
import type { AdaptationLog, AdaptationProfile } from '../types/models';
import { http } from './http';
import { toAdaptationLog, toAdaptationProfile } from './mappers';

/** Клиент модуля `adaptation` (Этап 8): активный профиль и журнал изменений. */

export async function fetchAdaptationProfile(): Promise<AdaptationProfile> {
  const { data } = await http.get<AdaptationProfileDto>('/adaptation');
  return toAdaptationProfile(data);
}

export async function updateAdaptationProfile(
  input: UpdateAdaptationInput,
): Promise<AdaptationProfile> {
  const { data } = await http.patch<AdaptationProfileDto>('/adaptation', input);
  return toAdaptationProfile(data);
}

export async function fetchAdaptationLogs(limit = 50): Promise<AdaptationLog[]> {
  const { data } = await http.get<AdaptationLogsResponseDto>('/adaptation/logs', {
    params: { limit },
  });
  return data.logs.map(toAdaptationLog);
}
