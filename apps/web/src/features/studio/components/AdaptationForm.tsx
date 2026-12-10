import { useEffect, useMemo, useState, type FC } from 'react';
import type { UpdateAdaptationInput } from '@quiz-factory/shared';
import { toApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { TextArea, TextInput } from '../../../components/ui/Field';
import { Notice } from '../../../components/ui/Notice';
import { useUpdateAdaptation } from '../../../hooks';
import { cn } from '../../../lib/cn';
import type { AdaptationProfile, Difficulty } from '../../../types/models';
import { DIFFICULTY_LABELS, DIFFICULTY_VALUES } from '../lib/labels';

const MIN_LENGTH = 20;
const MAX_LENGTH = 2000;

interface AdaptationDraft {
  preferredDifficulty: Difficulty;
  /** Хранится строкой, чтобы можно было стереть и набрать значение заново. */
  maxQuestionLength: string;
  toneStyle: string;
  customInstruction: string;
}

interface DraftErrors {
  maxQuestionLength?: string;
  toneStyle?: string;
  customInstruction?: string;
}

function toDraft(profile: AdaptationProfile): AdaptationDraft {
  return {
    preferredDifficulty: profile.preferredDifficulty,
    maxQuestionLength: String(profile.maxQuestionLength),
    toneStyle: profile.toneStyle,
    customInstruction: profile.customInstruction ?? '',
  };
}

function isSameDraft(draft: AdaptationDraft, baseline: AdaptationDraft): boolean {
  return (
    draft.preferredDifficulty === baseline.preferredDifficulty &&
    draft.maxQuestionLength === baseline.maxQuestionLength &&
    draft.toneStyle === baseline.toneStyle &&
    draft.customInstruction === baseline.customInstruction
  );
}

interface AdaptationFormProps {
  profile: AdaptationProfile;
}

/**
 * Параметры редакции. Каждая строка — правило, которое попадает в системный
 * промпт следующей генерации, поэтому эффект описан рядом с контролом.
 */
export const AdaptationForm: FC<AdaptationFormProps> = ({ profile }) => {
  const updateProfile = useUpdateAdaptation();

  const baseline = useMemo(() => toDraft(profile), [profile]);
  const [draft, setDraft] = useState<AdaptationDraft>(baseline);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const dirty = !isSameDraft(draft, baseline);

  useEffect(() => {
    if (!dirty) setDraft(baseline);
  }, [baseline, dirty]);

  const setField = <K extends keyof AdaptationDraft>(key: K, value: AdaptationDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setNotice(null);
  };

  const validate = (): DraftErrors => {
    const nextErrors: DraftErrors = {};
    const length = Number.parseInt(draft.maxQuestionLength, 10);

    if (!Number.isInteger(length) || length < MIN_LENGTH || length > MAX_LENGTH) {
      nextErrors.maxQuestionLength = `Нужно целое число от ${MIN_LENGTH} до ${MAX_LENGTH}`;
    }

    const tone = draft.toneStyle.trim();
    if (tone.length === 0) nextErrors.toneStyle = 'Укажите тон';
    else if (tone.length > 64) nextErrors.toneStyle = 'Не больше 64 символов';

    if (draft.customInstruction.length > MAX_LENGTH) {
      nextErrors.customInstruction = 'Не больше 2000 символов';
    }

    return nextErrors;
  };

  const handleSave = () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const patch: UpdateAdaptationInput = {};
    if (draft.preferredDifficulty !== baseline.preferredDifficulty) {
      patch.preferredDifficulty = draft.preferredDifficulty;
    }
    const length = Number.parseInt(draft.maxQuestionLength, 10);
    if (length !== profile.maxQuestionLength) patch.maxQuestionLength = length;
    const tone = draft.toneStyle.trim();
    if (tone !== profile.toneStyle) patch.toneStyle = tone;
    const instruction = draft.customInstruction.trim();
    const nextInstruction = instruction.length > 0 ? instruction : null;
    if (nextInstruction !== profile.customInstruction) patch.customInstruction = nextInstruction;

    if (Object.keys(patch).length === 0) {
      setDraft(baseline);
      return;
    }

    updateProfile.mutate(patch, {
      onSuccess: () => {
        setSaved(true);
        setNotice(null);
        setErrors({});
      },
      onError: (error) => {
        setSaved(false);
        setNotice(toApiError(error).message);
      },
    });
  };

  const rowClass = 'grid gap-2 border-t border-line py-4 md:grid-cols-[200px_minmax(0,1fr)] md:gap-6';

  return (
    <div className="border border-line p-[3px]">
      <div className="border border-line-strong bg-surface px-4 py-2 md:px-5">
        <div className={rowClass}>
          <div>
            <p id="difficulty-label" className="text-[13px] font-semibold leading-snug">
              Предпочтительная сложность
            </p>
            <p className="mt-1 text-[13px] leading-snug text-ink/55">
              {`Сейчас: ${DIFFICULTY_LABELS[profile.preferredDifficulty]}`}
            </p>
          </div>
          <div>
            <div
              role="radiogroup"
              aria-labelledby="difficulty-label"
              className="flex w-fit items-stretch gap-[3px] border border-line-strong bg-surface p-[3px]"
            >
              {DIFFICULTY_VALUES.map((value) => (
                <label
                  key={value}
                  className={cn(
                    'flex h-8 cursor-pointer items-center px-2.5 text-[13px] leading-none transition-colors',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                    draft.preferredDifficulty === value
                      ? 'bg-ink font-semibold text-paper'
                      : 'text-ink/60 hover:bg-well hover:text-ink',
                  )}
                >
                  <input
                    type="radio"
                    name="preferred-difficulty"
                    value={value}
                    checked={draft.preferredDifficulty === value}
                    onChange={() => setField('preferredDifficulty', value)}
                    className="sr-only"
                  />
                  {DIFFICULTY_LABELS[value]}
                </label>
              ))}
            </div>
            <p className="mt-2 text-[13px] leading-snug text-ink/60">
              Большинство новых вопросов генерируется этой сложности.
            </p>
          </div>
        </div>

        <div className={rowClass}>
          <div>
            <label htmlFor="max-question-length" className="text-[13px] font-semibold leading-snug">
              Максимальная длина вопроса
            </label>
            <p className="mt-1 text-[13px] leading-snug text-ink/55">
              {`Сейчас: ${profile.maxQuestionLength} символов`}
            </p>
          </div>
          <div>
            <div className="flex max-w-[200px] items-center gap-2">
              <TextInput
                id="max-question-length"
                type="number"
                inputMode="numeric"
                min={MIN_LENGTH}
                max={MAX_LENGTH}
                value={draft.maxQuestionLength}
                invalid={Boolean(errors.maxQuestionLength)}
                aria-describedby={
                  errors.maxQuestionLength ? 'max-question-length-error' : undefined
                }
                onChange={(event) => setField('maxQuestionLength', event.target.value)}
              />
              <span className="shrink-0 text-[13px] text-ink/60">символов</span>
            </div>
            {errors.maxQuestionLength ? (
              <p id="max-question-length-error" className="mt-1.5 text-[12.5px] text-alert">
                {errors.maxQuestionLength}
              </p>
            ) : null}
            <p className="mt-2 text-[13px] leading-snug text-ink/60">
              Текст вопроса не длиннее этого значения.
            </p>
          </div>
        </div>

        <div className={rowClass}>
          <div>
            <label htmlFor="tone-style" className="text-[13px] font-semibold leading-snug">
              Тон
            </label>
            <p className="mt-1 text-[13px] leading-snug text-ink/55">{`Сейчас: ${profile.toneStyle}`}</p>
          </div>
          <div>
            <TextInput
              id="tone-style"
              maxLength={64}
              value={draft.toneStyle}
              invalid={Boolean(errors.toneStyle)}
              aria-describedby={errors.toneStyle ? 'tone-style-error' : undefined}
              onChange={(event) => setField('toneStyle', event.target.value)}
            />
            {errors.toneStyle ? (
              <p id="tone-style-error" className="mt-1.5 text-[12.5px] text-alert">
                {errors.toneStyle}
              </p>
            ) : null}
            <p className="mt-2 text-[13px] leading-snug text-ink/60">
              Значение передаётся в системный промпт как tone_style.
            </p>
          </div>
        </div>

        <div className={rowClass}>
          <div>
            <label htmlFor="custom-instruction" className="text-[13px] font-semibold leading-snug">
              Дополнительная инструкция
            </label>
            <p className="mt-1 text-[13px] leading-snug text-ink/55">
              {profile.customInstruction ? 'Задана' : 'Не задана'}
            </p>
          </div>
          <div>
            <TextArea
              id="custom-instruction"
              rows={3}
              value={draft.customInstruction}
              invalid={Boolean(errors.customInstruction)}
              aria-describedby={
                errors.customInstruction ? 'custom-instruction-error' : undefined
              }
              onChange={(event) => setField('customInstruction', event.target.value)}
            />
            {errors.customInstruction ? (
              <p id="custom-instruction-error" className="mt-1.5 text-[12.5px] text-alert">
                {errors.customInstruction}
              </p>
            ) : null}
            <p className="mt-2 text-[13px] leading-snug text-ink/60">
              Добавляется в системный промпт при каждой генерации.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line py-4">
          <Button
            variant="primary"
            disabled={!dirty}
            isLoading={updateProfile.isPending}
            onClick={handleSave}
          >
            Сохранить параметры
          </Button>
          {dirty ? (
            <>
              <Button variant="ghost" onClick={() => setDraft(baseline)}>
                Отменить правки
              </Button>
              <span className="text-[13px] leading-snug text-ink/60">Есть несохранённые изменения</span>
            </>
          ) : null}
          {saved && !dirty ? <Notice tone="success">Параметры сохранены</Notice> : null}
          {notice ? <Notice tone="alert">Параметры не сохранены: {notice}</Notice> : null}
        </div>
      </div>
    </div>
  );
};
