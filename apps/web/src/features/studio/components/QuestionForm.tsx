import { useEffect, useState, type FC } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { toApiError } from '../../../api/http';
import { Button } from '../../../components/ui/Button';
import { Field, TextArea, TextInput } from '../../../components/ui/Field';
import { Notice, type NoticeTone } from '../../../components/ui/Notice';
import { useUpdateQuestion, useVerifyQuestion } from '../../../hooks';
import type { Question, QuizMechanic } from '../../../types/models';
import { DIFFICULTY_LABELS } from '../lib/labels';
import {
  diffDraft,
  hasErrors,
  isDraftDirty,
  toDraft,
  validateDraft,
  type QuestionDraft,
  type QuestionDraftErrors,
} from '../lib/question-draft';

const MAX_OPTIONS = 6;
const MIN_OPTIONS = 2;

interface FormNotice {
  tone: NoticeTone;
  text: string;
}

interface QuestionFormProps {
  question: Question;
  mechanic: QuizMechanic;
  /** Родитель предупреждает о несохранённых правках перед сменой вопроса. */
  onDirtyChange: (dirty: boolean) => void;
}

/**
 * Форма выбранного вопроса.
 *
 * Черновик живёт локально: на сервер уходят только изменённые поля, поэтому
 * правка одной фразы не переписывает варианты и объяснение. При сбое
 * сохранения введённые значения остаются в форме.
 */
export const QuestionForm: FC<QuestionFormProps> = ({ question, mechanic, onDirtyChange }) => {
  const updateQuestion = useUpdateQuestion(question.id);
  const verifyQuestion = useVerifyQuestion(question.id);

  const [draft, setDraft] = useState<QuestionDraft>(() => toDraft(question));
  const [errors, setErrors] = useState<QuestionDraftErrors>({});
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [mediaBroken, setMediaBroken] = useState(false);

  const isPersonality = mechanic === 'personality_match';
  const dirty = isDraftDirty(question, draft, mechanic);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    setMediaBroken(false);
  }, [draft.mediaUrl]);

  const patchDraft = (patch: Partial<QuestionDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const updateOption = (index: number, value: string) => {
    setDraft((current) => ({
      ...current,
      options: current.options.map((option, optionIndex) =>
        optionIndex === index ? value : option,
      ),
    }));
  };

  const addOption = () => {
    setDraft((current) =>
      current.options.length >= MAX_OPTIONS
        ? current
        : { ...current, options: [...current.options, ''] },
    );
  };

  const removeOption = (index: number) => {
    setDraft((current) => {
      if (current.options.length <= MIN_OPTIONS) return current;
      const options = current.options.filter((_, optionIndex) => optionIndex !== index);
      const correctOption =
        current.correctOption === null
          ? null
          : current.correctOption === index
            ? null
            : current.correctOption > index
              ? current.correctOption - 1
              : current.correctOption;
      return { ...current, options, correctOption };
    });
  };

  const handleSave = () => {
    const nextErrors = validateDraft(mechanic, draft);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      setNotice({ tone: 'alert', text: 'Проверьте поля формы' });
      return;
    }

    const patch = diffDraft(question, draft, mechanic);
    if (!patch) return;

    updateQuestion.mutate(patch, {
      onSuccess: () => setNotice({ tone: 'success', text: 'Изменения сохранены' }),
      onError: (error) => setNotice({ tone: 'alert', text: toApiError(error).message }),
    });
  };

  const handleVerify = () => {
    verifyQuestion.mutate(undefined, {
      onSuccess: () => setNotice({ tone: 'success', text: 'Вопрос подтверждён' }),
      onError: (error) => setNotice({ tone: 'alert', text: toApiError(error).message }),
    });
  };

  const canSave = dirty && !hasErrors(errors);
  const showMediaPreview = draft.mediaUrl.trim().length > 0 && !mediaBroken;

  return (
    <div className="min-w-0 border border-line p-[3px]">
      <div className="border border-line-strong bg-surface px-4 py-4 md:px-5 md:py-5">
        <Field
          label="Текст вопроса"
          htmlFor="question-text"
          error={errors.text}
          hint={`${draft.text.trim().length} символов`}
        >
          <TextArea
            id="question-text"
            rows={3}
            value={draft.text}
            invalid={Boolean(errors.text)}
            aria-describedby={errors.text ? 'question-text-message' : undefined}
            onChange={(event) => patchDraft({ text: event.target.value })}
          />
        </Field>

        <div className="mt-5">
          <p className="text-[13px] font-semibold leading-snug">Варианты ответов</p>
          {errors.options ? (
            <p id="question-options-error" className="mt-1 text-[12.5px] leading-snug text-alert">
              {errors.options}
            </p>
          ) : null}
          {errors.correctOption ? (
            <p id="question-correct-error" className="mt-1 text-[12.5px] leading-snug text-alert">
              {errors.correctOption}
            </p>
          ) : null}

          <ul className="mt-2 space-y-2">
            {draft.options.map((option, index) => {
              const weights = question.archetypeWeights?.[index];
              const weightEntries = weights
                ? Object.entries(weights).sort(([, left], [, right]) => right - left)
                : [];

              return (
                <li
                  key={index}
                  className="grid grid-cols-[28px_minmax(0,1fr)_32px] items-center gap-x-2"
                >
                  <span className="col-start-1 row-start-1 flex items-center justify-center">
                    {isPersonality ? (
                      <span className="font-display text-[13px] leading-none text-ink/50">
                        {index + 1}
                      </span>
                    ) : (
                      <input
                        type="radio"
                        name={`correct-${question.id}`}
                        aria-label={`Правильный ответ: вариант ${index + 1}`}
                        checked={draft.correctOption === index}
                        onChange={() => patchDraft({ correctOption: index })}
                        className="h-4 w-4 accent-accent"
                      />
                    )}
                  </span>

                  <TextInput
                    id={`${question.id}-option-${index}`}
                    aria-label={`Вариант ${index + 1}`}
                    value={option}
                    invalid={Boolean(errors.options)}
                    aria-describedby={errors.options ? 'question-options-error' : undefined}
                    className="col-start-2 row-start-1 min-w-0"
                    onChange={(event) => updateOption(index, event.target.value)}
                  />

                  <Button
                    size="sm"
                    variant="ghost"
                    className="col-start-3 row-start-1 justify-self-end"
                    aria-label={`Удалить вариант ${index + 1}`}
                    disabled={isPersonality || draft.options.length <= MIN_OPTIONS}
                    onClick={() => removeOption(index)}
                  >
                    <Trash2 size={15} strokeWidth={1.5} aria-hidden />
                  </Button>

                  {weightEntries.length > 0 ? (
                    <div className="col-span-2 col-start-2 row-start-2 mt-1 flex flex-wrap items-center gap-1">
                      {weightEntries.map(([name, weight]) => (
                        <span
                          key={name}
                          className="inline-flex items-baseline gap-1 rounded-control border border-line bg-well px-1.5 py-[3px] text-[12px] leading-none text-ink/70"
                        >
                          {name}
                          <span className="font-display tabular-nums text-ink">{`+${weight}`}</span>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              size="sm"
              variant="quiet"
              icon={Plus}
              disabled={isPersonality || draft.options.length >= MAX_OPTIONS}
              onClick={addOption}
            >
              Добавить вариант
            </Button>
            {isPersonality ? (
              <span className="text-[13px] leading-snug text-ink/60">
                Веса архетипов заданы по числу вариантов и здесь не редактируются
              </span>
            ) : (
              <span className="text-[13px] leading-snug text-ink/60">
                Правильный ответ — переключатель слева от варианта
              </span>
            )}
          </div>
        </div>

        <Field
          className="mt-5"
          label="Объяснение"
          htmlFor="question-explanation"
          hint="Показывается игроку после ответа"
        >
          <TextArea
            id="question-explanation"
            rows={2}
            value={draft.explanation}
            onChange={(event) => patchDraft({ explanation: event.target.value })}
          />
        </Field>

        <Field
          className="mt-5"
          label="Изображение вопроса"
          htmlFor="question-media"
          hint="Адрес изображения из собранных материалов"
          error={errors.mediaUrl}
        >
          <div className="flex items-start gap-2">
            <TextInput
              id="question-media"
              value={draft.mediaUrl}
              placeholder="https://"
              invalid={Boolean(errors.mediaUrl)}
              aria-describedby={errors.mediaUrl ? 'question-media-message' : undefined}
              onChange={(event) => patchDraft({ mediaUrl: event.target.value })}
            />
            {draft.mediaUrl.trim().length > 0 ? (
              <Button
                size="md"
                variant="quiet"
                icon={X}
                onClick={() => patchDraft({ mediaUrl: '' })}
              >
                Убрать
              </Button>
            ) : null}
          </div>
          {showMediaPreview ? (
            <img
              src={draft.mediaUrl}
              alt="Предпросмотр изображения вопроса"
              className="mt-3 max-h-[180px] w-full border border-line bg-well object-contain"
              onError={() => setMediaBroken(true)}
            />
          ) : null}
        </Field>

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-4">
          <Button variant="primary" disabled={!canSave} isLoading={updateQuestion.isPending} onClick={handleSave}>
            Сохранить изменения
          </Button>
          <Button
            variant="quiet"
            disabled={question.isVerified}
            isLoading={verifyQuestion.isPending}
            onClick={handleVerify}
          >
            Подтвердить вопрос
          </Button>
          <span className="text-[13px] leading-snug text-ink/60">
            {`Сложность: ${DIFFICULTY_LABELS[question.difficulty]}. Сохранение помечает вопрос подтверждённым.`}
          </span>
        </div>

        {notice ? (
          <Notice
            tone={notice.tone}
            className="mt-3"
            onDismiss={() => setNotice(null)}
          >
            {notice.text}
          </Notice>
        ) : null}
      </div>
    </div>
  );
};
