/**
 * Профиль адаптации редактора (Этап 8, ADR §3.4, PRD §4.6).
 *
 * Одна активная запись `adaptation_profiles`. Каждое реальное изменение поля
 * пишется в `adaptation_logs` (`changed_field`, `old_value`, `new_value`,
 * `reason`) — журнал объясняет, «как это повлияло на систему».
 *
 * Активный профиль инъецируется в системный промпт генерации (см.
 * `jobs/generation/pipeline.ts` → `buildPrompt`) и автоматически уточняется
 * по правкам редактора (см. `auto-adapt.ts`).
 */

import type { AdaptationLog, AdaptationProfile, Difficulty } from '../../db/schema.js';
import type {
  AdaptationLogInput,
  AdaptationProfileUpdatePatch,
  AdaptationRepository,
} from './repository.js';

/** Поля профиля, доступные для правки через `PATCH /adaptation`. */
export interface AdaptationProfileInput {
  preferredDifficulty?: Difficulty;
  maxQuestionLength?: number;
  toneStyle?: string;
  customInstruction?: string | null;
}

export interface UpdateAdaptationResult {
  profile: AdaptationProfile;
  /** Имена изменённых колонок (пусто — если ничего не поменялось). */
  changedFields: string[];
}

export interface AdaptationService {
  /** Активный профиль (создаёт дефолтный при первом обращении). */
  getProfile(): Promise<AdaptationProfile>;
  updateProfile(input: AdaptationProfileInput): Promise<UpdateAdaptationResult>;
  listLogs(limit: number): Promise<AdaptationLog[]>;
}

/** Соответствие колонки профиля и `adaptation_logs.changed_field`. */
const PROFILE_FIELDS: ReadonlyArray<{
  key: keyof AdaptationProfileUpdatePatch;
  changedField: string;
}> = [
  { key: 'preferredDifficulty', changedField: 'preferred_difficulty' },
  { key: 'maxQuestionLength', changedField: 'max_question_length' },
  { key: 'toneStyle', changedField: 'tone_style' },
  { key: 'customInstruction', changedField: 'custom_instruction' },
];

export function createAdaptationService(repo: AdaptationRepository): AdaptationService {
  const getOrCreateActive = async (): Promise<AdaptationProfile> =>
    (await repo.getActiveProfile()) ?? (await repo.createDefaultProfile());

  return {
    getProfile: getOrCreateActive,

    async updateProfile(input) {
      const profile = await getOrCreateActive();
      const patch = toPatch(input);
      const logs = buildManualLogs(profile, patch);

      if (logs.length === 0) {
        return { profile, changedFields: [] };
      }

      const updated = await repo.updateProfile(profile.id, patch);
      await repo.insertLogs(logs.map((log) => ({ ...log, profileId: profile.id })));
      return { profile: updated, changedFields: logs.map((log) => log.changedField) };
    },

    async listLogs(limit) {
      return repo.listLogs(normalizeLimit(limit));
    },
  };
}

/** Убирает `undefined`-поля; пустой объект → пустой патч. */
function toPatch(input: AdaptationProfileInput): AdaptationProfileUpdatePatch {
  const patch: AdaptationProfileUpdatePatch = {};
  if (input.preferredDifficulty !== undefined) {
    patch.preferredDifficulty = input.preferredDifficulty;
  }
  if (input.maxQuestionLength !== undefined) patch.maxQuestionLength = input.maxQuestionLength;
  if (input.toneStyle !== undefined) patch.toneStyle = input.toneStyle;
  if (input.customInstruction !== undefined) patch.customInstruction = input.customInstruction;
  return patch;
}

/**
 * Строит логи только для реально изменённых полей. Значения сравниваются
 * после нормализации (null остаётся null, остальное — строкой).
 */
function buildManualLogs(
  profile: AdaptationProfile,
  patch: AdaptationProfileUpdatePatch,
): Omit<AdaptationLogInput, 'profileId'>[] {
  const logs: Omit<AdaptationLogInput, 'profileId'>[] = [];
  for (const { key, changedField } of PROFILE_FIELDS) {
    if (!(key in patch)) continue;
    const nextValue = patch[key];
    if (nextValue === undefined) continue;
    const oldValue = profile[key] as string | number | null;
    if (sameValue(oldValue, nextValue)) continue;
    logs.push({
      changedField,
      oldValue: serializeValue(oldValue),
      newValue: serializeValue(nextValue),
      reason: 'manual',
    });
  }
  return logs;
}

function sameValue(
  current: string | number | null,
  next: string | number | null | undefined,
): boolean {
  if (next === undefined) return true;
  return current === next;
}

/** Значение колонки → текст журнала. */
export function serializeValue(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

/** Ограничивает лимит журнала разумным диапазоном (1..200). */
function normalizeLimit(limit: number): number {
  if (!Number.isFinite(limit)) return 50;
  return Math.min(200, Math.max(1, Math.trunc(limit)));
}
