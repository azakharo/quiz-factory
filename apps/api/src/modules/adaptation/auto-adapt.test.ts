import { describe, it, expect } from 'vitest';
import type { AdaptationLog, AdaptationProfile } from '../../db/schema.js';
import type {
  AdaptationLogInput,
  AdaptationProfileUpdatePatch,
  AdaptationRepository,
} from './repository.js';
import {
  createEditorialAdaptationHook,
  inferAdaptationFromEdit,
  MIN_ADAPTIVE_QUESTION_LENGTH,
} from './auto-adapt.js';

/**
 * Юнит-тесты авто-адаптации по правкам редактора (Этап 8).
 */

const PROFILE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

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
    this.inserted.push(...entries);
  }

  async listLogs(): Promise<AdaptationLog[]> {
    return [];
  }
}

describe('inferAdaptationFromEdit', () => {
  it('сокращение длинного вопроса снижает max_question_length', () => {
    const result = inferAdaptationFromEdit(makeProfile({ maxQuestionLength: 200 }), {
      oldText: 'А'.repeat(180),
      newText: 'Б'.repeat(120),
    });

    expect(result.patch).toEqual({ maxQuestionLength: 120 });
    expect(result.logs).toEqual([
      {
        changedField: 'max_question_length',
        oldValue: '200',
        newValue: '120',
        reason: 'auto',
      },
    ]);
  });

  it('не сокращает лимит ниже MIN_ADAPTIVE_QUESTION_LENGTH', () => {
    const result = inferAdaptationFromEdit(makeProfile({ maxQuestionLength: 200 }), {
      oldText: 'А'.repeat(150),
      newText: 'Б'.repeat(10),
    });

    expect(result.patch).toEqual({ maxQuestionLength: MIN_ADAPTIVE_QUESTION_LENGTH });
  });

  it('удлинение вопроса не меняет профиль', () => {
    const result = inferAdaptationFromEdit(makeProfile({ maxQuestionLength: 200 }), {
      oldText: 'короткий',
      newText: 'гораздо более длинный текст вопроса',
    });

    expect(result).toEqual({ patch: {}, logs: [] });
  });

  it('если новый текст не короче текущего лимита — изменений нет', () => {
    const result = inferAdaptationFromEdit(makeProfile({ maxQuestionLength: 100 }), {
      oldText: 'А'.repeat(180),
      newText: 'Б'.repeat(100),
    });

    expect(result).toEqual({ patch: {}, logs: [] });
  });
});

describe('createEditorialAdaptationHook', () => {
  it('применяет патч и пишет событие reason=auto', async () => {
    const repo = new FakeAdaptationRepository(makeProfile({ maxQuestionLength: 200 }));
    const hook = createEditorialAdaptationHook(repo);

    await hook.onQuestionEdited({ oldText: 'А'.repeat(180), newText: 'Б'.repeat(90) });

    expect(repo.profile?.maxQuestionLength).toBe(90);
    expect(repo.inserted).toEqual([
      {
        profileId: PROFILE_ID,
        changedField: 'max_question_length',
        oldValue: '200',
        newValue: '90',
        reason: 'auto',
      },
    ]);
  });

  it('без активного профиля правка ничего не пишет', async () => {
    const repo = new FakeAdaptationRepository(null);
    const hook = createEditorialAdaptationHook(repo);

    await hook.onQuestionEdited({ oldText: 'А'.repeat(180), newText: 'Б'.repeat(90) });

    expect(repo.profile).toBeNull();
    expect(repo.inserted).toHaveLength(0);
  });
});
