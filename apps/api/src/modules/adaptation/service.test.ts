import { describe, it, expect } from 'vitest';
import type { AdaptationLog, AdaptationProfile } from '../../db/schema.js';
import type {
  AdaptationLogInput,
  AdaptationProfileUpdatePatch,
  AdaptationRepository,
} from './repository.js';
import { createAdaptationService } from './service.js';

/**
 * Юнит-тесты профиля адаптации (Этап 8). PostgreSQL не нужен:
 * репозиторий подменён in-memory фейком (DI).
 */

const PROFILE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const LOG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeProfile(overrides: Partial<AdaptationProfile> = {}): AdaptationProfile {
  return {
    id: PROFILE_ID,
    name: 'default',
    preferredDifficulty: 'medium',
    maxQuestionLength: 200,
    toneStyle: 'neutral',
    customInstruction: null,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

class FakeAdaptationRepository implements AdaptationRepository {
  profile: AdaptationProfile | null;
  readonly logs: AdaptationLog[] = [];
  readonly inserted: AdaptationLogInput[] = [];

  constructor(profile: AdaptationProfile | null) {
    this.profile = profile;
  }

  async getActiveProfile(): Promise<AdaptationProfile | null> {
    return this.profile;
  }

  async createDefaultProfile(): Promise<AdaptationProfile> {
    this.profile = makeProfile();
    return this.profile;
  }

  async updateProfile(
    _id: string,
    patch: AdaptationProfileUpdatePatch,
  ): Promise<AdaptationProfile> {
    if (!this.profile) throw new Error('no profile');
    this.profile = { ...this.profile, ...patch };
    return this.profile;
  }

  async insertLogs(entries: AdaptationLogInput[]): Promise<void> {
    for (const entry of entries) {
      this.inserted.push(entry);
      this.logs.push({
        id: LOG_ID,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        ...entry,
      });
    }
  }

  async listLogs(limit: number): Promise<AdaptationLog[]> {
    return this.logs.slice(0, limit);
  }
}

describe('adaptation service', () => {
  it('getProfile создаёт дефолтный профиль при отсутствии активного', async () => {
    const repo = new FakeAdaptationRepository(null);
    const service = createAdaptationService(repo);

    const profile = await service.getProfile();

    expect(profile.id).toBe(PROFILE_ID);
    expect(profile.isActive).toBe(true);
  });

  it('PATCH логирует только реально изменённые поля (reason=manual)', async () => {
    const repo = new FakeAdaptationRepository(makeProfile());
    const service = createAdaptationService(repo);

    const result = await service.updateProfile({
      preferredDifficulty: 'hard',
      maxQuestionLength: 120,
      toneStyle: 'neutral',
    });

    expect(result.changedFields).toEqual(['preferred_difficulty', 'max_question_length']);
    expect(result.profile.preferredDifficulty).toBe('hard');
    expect(result.profile.maxQuestionLength).toBe(120);
    expect(repo.inserted).toEqual([
      {
        profileId: PROFILE_ID,
        changedField: 'preferred_difficulty',
        oldValue: 'medium',
        newValue: 'hard',
        reason: 'manual',
      },
      {
        profileId: PROFILE_ID,
        changedField: 'max_question_length',
        oldValue: '200',
        newValue: '120',
        reason: 'manual',
      },
    ]);
  });

  it('изменение customInstruction на null тоже пишется в журнал', async () => {
    const repo = new FakeAdaptationRepository(makeProfile({ customInstruction: 'Без сленга' }));
    const service = createAdaptationService(repo);

    const result = await service.updateProfile({ customInstruction: null });

    expect(result.changedFields).toEqual(['custom_instruction']);
    expect(repo.inserted[0]).toMatchObject({
      changedField: 'custom_instruction',
      oldValue: 'Без сленга',
      newValue: null,
      reason: 'manual',
    });
  });

  it('пустой/неизменённый патч не пишет логов', async () => {
    const repo = new FakeAdaptationRepository(makeProfile());
    const service = createAdaptationService(repo);

    const result = await service.updateProfile({ preferredDifficulty: 'medium' });

    expect(result.changedFields).toEqual([]);
    expect(repo.inserted).toHaveLength(0);
  });

  it('listLogs отдаёт журнал с нормализованным лимитом', async () => {
    const repo = new FakeAdaptationRepository(makeProfile());
    const service = createAdaptationService(repo);
    await service.updateProfile({ toneStyle: 'informal' });

    const logs = await service.listLogs(50);

    expect(logs).toHaveLength(1);
    expect(logs[0]?.reason).toBe('manual');
  });
});
