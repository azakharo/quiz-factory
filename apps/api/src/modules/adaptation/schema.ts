/**
 * HTTP-схемы и сериализация профиля адаптации (Этап 8, ADR §3.4).
 *
 * Date → ISO string на границе API; значения журнала уже хранятся строками.
 */

import { Type, type Static } from '@sinclair/typebox';
import { enumSchema } from '../../db/enum-schema.js';
import { difficultyEnum, type AdaptationLog, type AdaptationProfile } from '../../db/schema.js';

const DifficultySchema = enumSchema(difficultyEnum.enumValues);

export const AdaptationProfileSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  preferredDifficulty: DifficultySchema,
  maxQuestionLength: Type.Integer({ minimum: 1 }),
  toneStyle: Type.String(),
  customInstruction: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

/** Тело `PATCH /adaptation` — хотя бы одно поле. */
export const UpdateAdaptationBody = Type.Partial(
  Type.Object({
    preferredDifficulty: DifficultySchema,
    maxQuestionLength: Type.Integer({ minimum: 20, maximum: 2000 }),
    toneStyle: Type.String({ minLength: 1, maxLength: 64 }),
    customInstruction: Type.Union([Type.String({ maxLength: 2000 }), Type.Null()]),
  }),
  { minProperties: 1 },
);

export const AdaptationLogSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  profileId: Type.String({ format: 'uuid' }),
  changedField: Type.String(),
  oldValue: Type.Union([Type.String(), Type.Null()]),
  newValue: Type.Union([Type.String(), Type.Null()]),
  reason: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
});

export const AdaptationLogsResponse = Type.Object({
  logs: Type.Array(AdaptationLogSchema),
});

export function serializeProfile(
  profile: AdaptationProfile,
): Static<typeof AdaptationProfileSchema> {
  return {
    id: profile.id,
    name: profile.name,
    preferredDifficulty: profile.preferredDifficulty,
    maxQuestionLength: profile.maxQuestionLength,
    toneStyle: profile.toneStyle,
    customInstruction: profile.customInstruction,
    isActive: profile.isActive,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function serializeLog(log: AdaptationLog): Static<typeof AdaptationLogSchema> {
  return {
    id: log.id,
    profileId: log.profileId,
    changedField: log.changedField,
    oldValue: log.oldValue,
    newValue: log.newValue,
    reason: log.reason,
    createdAt: log.createdAt.toISOString(),
  };
}
