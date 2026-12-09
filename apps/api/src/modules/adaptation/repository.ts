/**
 * Drizzle-репозиторий профиля адаптации и журнала изменений (Этап 8, ADR §3.4).
 *
 * Профиль один: `adaptation_profiles.is_active=true` — активная запись.
 * Если активной записи нет, сервис создаёт профиль с дефолтными параметрами.
 */

import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  adaptationLogs,
  adaptationProfiles,
  type AdaptationLog,
  type AdaptationProfile,
  type Difficulty,
} from '../../db/schema.js';

/** Изменяемые поля профиля (без `id`/`isActive`/таймстемпов). */
export interface AdaptationProfileUpdatePatch {
  preferredDifficulty?: Difficulty;
  maxQuestionLength?: number;
  toneStyle?: string;
  customInstruction?: string | null;
}

/** Запись события в журнал изменений профиля. */
export interface AdaptationLogInput {
  profileId: string;
  changedField: string;
  oldValue: string | null;
  newValue: string | null;
  /** `manual` — ручная правка, `auto` — выведено из правок редактора. */
  reason: 'manual' | 'auto';
}

/** Абстракция хранилища — подменяется in-memory фейком в тестах. */
export interface AdaptationRepository {
  getActiveProfile(): Promise<AdaptationProfile | null>;
  /** Создаёт активный профиль с дефолтными параметрами (seed on demand). */
  createDefaultProfile(): Promise<AdaptationProfile>;
  updateProfile(id: string, patch: AdaptationProfileUpdatePatch): Promise<AdaptationProfile>;
  insertLogs(entries: AdaptationLogInput[]): Promise<void>;
  /** Журнал изменений, новые сверху. */
  listLogs(limit: number): Promise<AdaptationLog[]>;
}

/** Реализация `AdaptationRepository` поверх PostgreSQL/Drizzle. */
export const drizzleAdaptationRepository: AdaptationRepository = {
  async getActiveProfile() {
    const rows = await db
      .select()
      .from(adaptationProfiles)
      .where(eq(adaptationProfiles.isActive, true))
      .limit(1);
    return rows[0] ?? null;
  },

  async createDefaultProfile() {
    const rows = await db
      .insert(adaptationProfiles)
      .values({ name: 'default', isActive: true })
      .returning();
    const profile = rows[0];
    if (!profile) throw new Error('Failed to create default adaptation profile');
    return profile;
  },

  async updateProfile(id, patch) {
    const rows = await db
      .update(adaptationProfiles)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(adaptationProfiles.id, id))
      .returning();
    const profile = rows[0];
    if (!profile) throw new Error(`Adaptation profile ${id} not found`);
    return profile;
  },

  async insertLogs(entries) {
    if (entries.length === 0) return;
    await db.insert(adaptationLogs).values(entries);
  },

  async listLogs(limit) {
    return db.select().from(adaptationLogs).orderBy(desc(adaptationLogs.createdAt)).limit(limit);
  },
};
