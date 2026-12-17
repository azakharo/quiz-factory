/**
 * Прохождение опросника и runtime-адаптация (Этап 7, ADR §3.4, PRD §4.3/§4.6).
 *
 * Состояние попытки не хранится отдельными колонками: ответы, счёт, траектория
 * сложности и итог лежат в `quiz_attempts`. Текущая серия (`streak`) и выбор
 * следующего вопроса выводятся из массива `answers` при каждом запросе.
 *
 * Логика адаптации (только для механик с правильным ответом):
 *   - `streak >= 2` → следующий вопрос сложнее;
 *   - ошибка       → следующий вопрос проще;
 *   - иначе        → сложность сохраняется.
 * Для `personality_match` «неправильных» ответов нет, поэтому вопросы идут
 * в порядке возрастания сложности без переключений.
 */

import {
  difficultyEnum,
  type Difficulty,
  type Question,
  type Quiz,
  type QuizAttempt,
  type QuizMechanic,
} from '../../db/schema.js';
import type { AttemptsRepository } from './repository.js';

const DIFFICULTY_ORDER: readonly Difficulty[] = difficultyEnum.enumValues;

export interface AttemptAnswerRecord {
  questionId: string;
  selectedOption: number;
  /** `null` для `personality_match` — там нет правильных/неправильных ответов. */
  isCorrect: boolean | null;
  difficulty: Difficulty;
}

export interface DifficultyTraceEntry {
  questionId: string;
  difficulty: Difficulty;
  isCorrect: boolean | null;
  /** Серия правильных ответов после этого вопроса. */
  streak: number;
}

export interface ScoreResult {
  type: 'score';
  correct: number;
  total: number;
  percentage: number;
}

export interface ArchetypeResult {
  type: 'archetype';
  archetype: string | null;
  weights: Record<string, number>;
}

export type AttemptResult = ScoreResult | ArchetypeResult;

export interface AnswerFeedback {
  questionId: string;
  isCorrect: boolean | null;
  correctOption: number | null;
  explanation: string | null;
  score: number;
  streak: number;
  nextQuestion: Question | null;
  completed: boolean;
  result: AttemptResult | null;
}

export type StartAttemptResult =
  | { kind: 'ok'; attempt: QuizAttempt; quiz: Quiz; questions: Question[] }
  | { kind: 'quiz_not_found' }
  | { kind: 'quiz_not_ready' }
  | { kind: 'no_questions' };

export type SubmitAnswerResult =
  | { kind: 'ok'; attempt: QuizAttempt; feedback: AnswerFeedback }
  | { kind: 'not_found' }
  | { kind: 'already_completed' }
  | { kind: 'invalid'; message: string };

export type GetAttemptResult =
  | { kind: 'ok'; attempt: QuizAttempt; quiz: Quiz }
  | { kind: 'not_found' };

export interface SubmitAnswerInput {
  questionId: string;
  selectedOption: number;
}

export interface AttemptsService {
  startAttempt(quizId: string): Promise<StartAttemptResult>;
  submitAnswer(attemptId: string, input: SubmitAnswerInput): Promise<SubmitAnswerResult>;
  getAttempt(attemptId: string): Promise<GetAttemptResult>;
}

/** Создаёт сервис прохождений поверх абстрактного репозитория (DI для тестов). */
export function createAttemptsService(repo: AttemptsRepository): AttemptsService {
  return {
    async startAttempt(quizId) {
      const quiz = await repo.getQuiz(quizId);
      if (!quiz) return { kind: 'quiz_not_found' };

      // Играть можно только проверенный опросник (PRD §4.3, §4.5).
      if (quiz.status !== 'ready') return { kind: 'quiz_not_ready' };

      const questions = sortQuestions(await repo.listQuestions(quizId));
      if (questions.length === 0) return { kind: 'no_questions' };

      const attempt = await repo.createAttempt({
        quizId,
        answers: [],
        score: 0,
        difficultyTrace: [],
        result: 'in_progress',
      });
      return { kind: 'ok', attempt, quiz, questions };
    },

    async submitAnswer(attemptId, input) {
      const attempt = await repo.getAttempt(attemptId);
      if (!attempt) return { kind: 'not_found' };
      if (attempt.result !== 'in_progress') return { kind: 'already_completed' };

      const quiz = await repo.getQuiz(attempt.quizId);
      if (!quiz) return { kind: 'not_found' };

      const allQuestions = sortQuestions(await repo.listQuestions(attempt.quizId));
      const question = allQuestions.find((q) => q.id === input.questionId);
      if (!question) {
        return { kind: 'invalid', message: 'Question does not belong to this quiz' };
      }

      const answers = readAnswers(attempt.answers);
      if (answers.some((a) => a.questionId === question.id)) {
        return { kind: 'invalid', message: 'Question already answered' };
      }

      const options = readOptions(question.options);
      if (input.selectedOption < 0 || input.selectedOption >= options.length) {
        return { kind: 'invalid', message: 'selectedOption is out of range' };
      }

      const isCorrect = resolveCorrectness(quiz.mechanic, question, input.selectedOption);
      const answer: AttemptAnswerRecord = {
        questionId: question.id,
        selectedOption: input.selectedOption,
        isCorrect,
        difficulty: question.difficulty,
      };
      const nextAnswers = [...answers, answer];
      const streak = currentStreak(nextAnswers);
      const score = attempt.score + (isCorrect === true ? 1 : 0);

      const difficultyTrace = readTrace(attempt.difficultyTrace);
      nextTrace(difficultyTrace, answer, streak);

      const answeredIds = new Set(nextAnswers.map((a) => a.questionId));
      const remaining = allQuestions.filter((q) => !answeredIds.has(q.id));
      const targetDifficulty = nextTargetDifficulty(
        quiz.mechanic,
        question.difficulty,
        isCorrect,
        streak,
      );
      const nextQuestion = chooseNextQuestion(remaining, targetDifficulty) ?? null;
      const completed = nextQuestion === null;
      const result = completed ? computeResult(quiz.mechanic, allQuestions, nextAnswers) : null;

      const updated = await repo.updateAttempt(attemptId, {
        answers: nextAnswers,
        score,
        difficultyTrace,
        result: result ? JSON.stringify(result) : 'in_progress',
      });
      if (!updated) return { kind: 'not_found' };

      return {
        kind: 'ok',
        attempt: updated,
        feedback: {
          questionId: question.id,
          isCorrect,
          correctOption: question.correctOption,
          explanation: question.explanation,
          score,
          streak,
          nextQuestion,
          completed,
          result,
        },
      };
    },

    async getAttempt(attemptId) {
      const attempt = await repo.getAttempt(attemptId);
      if (!attempt) return { kind: 'not_found' };
      const quiz = await repo.getQuiz(attempt.quizId);
      if (!quiz) return { kind: 'not_found' };
      return { kind: 'ok', attempt, quiz };
    },
  };
}

/** Разбирает сохранённый `result`; `in_progress` → null. */
export function parseAttemptResult(raw: string): AttemptResult | null {
  if (raw === 'in_progress') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      ((parsed as AttemptResult).type === 'score' || (parsed as AttemptResult).type === 'archetype')
    ) {
      return parsed as AttemptResult;
    }
    return null;
  } catch {
    return null;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Чтение JSONB-полей с runtime-проверками
// ──────────────────────────────────────────────────────────────────────────

export function readAnswers(value: unknown): AttemptAnswerRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): AttemptAnswerRecord[] => {
    if (
      typeof item === 'object' &&
      item !== null &&
      typeof (item as AttemptAnswerRecord).questionId === 'string' &&
      typeof (item as AttemptAnswerRecord).selectedOption === 'number'
    ) {
      return [item as AttemptAnswerRecord];
    }
    return [];
  });
}

export function readTrace(value: unknown): DifficultyTraceEntry[] {
  return Array.isArray(value) ? (value as DifficultyTraceEntry[]) : [];
}

function readOptions(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((o): o is string => typeof o === 'string') : [];
}

function readWeights(value: unknown): Record<string, number>[] | null {
  return Array.isArray(value) ? (value as Record<string, number>[]) : null;
}

// ──────────────────────────────────────────────────────────────────────────
// Логика адаптации и результата
// ──────────────────────────────────────────────────────────────────────────

function rankOf(difficulty: Difficulty): number {
  return DIFFICULTY_ORDER.indexOf(difficulty);
}

function shiftDifficulty(difficulty: Difficulty, delta: number): Difficulty {
  const next = Math.min(DIFFICULTY_ORDER.length - 1, Math.max(0, rankOf(difficulty) + delta));
  return DIFFICULTY_ORDER[next] ?? difficulty;
}

/** Сортирует вопросы по возрастанию сложности (внутри — по времени создания). */
function sortQuestions(questions: Question[]): Question[] {
  return [...questions].sort(
    (a, b) =>
      rankOf(a.difficulty) - rankOf(b.difficulty) || a.createdAt.getTime() - b.createdAt.getTime(),
  );
}

function resolveCorrectness(
  mechanic: QuizMechanic,
  question: Question,
  selectedOption: number,
): boolean | null {
  if (mechanic === 'personality_match') return null;
  return question.correctOption !== null && question.correctOption === selectedOption;
}

/** Текущая серия правильных ответов (хвост массива ответов). */
function currentStreak(answers: AttemptAnswerRecord[]): number {
  let streak = 0;
  for (let i = answers.length - 1; i >= 0; i -= 1) {
    if (answers[i]?.isCorrect !== true) break;
    streak += 1;
  }
  return streak;
}

function nextTargetDifficulty(
  mechanic: QuizMechanic,
  current: Difficulty,
  isCorrect: boolean | null,
  streak: number,
): Difficulty | null {
  if (mechanic === 'personality_match') return null;
  if (isCorrect === false) return shiftDifficulty(current, -1);
  if (isCorrect === true && streak >= 2) return shiftDifficulty(current, 1);
  return current;
}

function chooseNextQuestion(
  remaining: Question[],
  target: Difficulty | null,
): Question | undefined {
  const first = remaining[0];
  if (!first) return undefined;
  if (target === null) return first;

  const exact = remaining.find((q) => q.difficulty === target);
  if (exact) return exact;

  const targetRank = rankOf(target);
  return [...remaining].sort(
    (a, b) =>
      Math.abs(rankOf(a.difficulty) - targetRank) - Math.abs(rankOf(b.difficulty) - targetRank) ||
      rankOf(a.difficulty) - rankOf(b.difficulty),
  )[0];
}

function nextTrace(
  trace: DifficultyTraceEntry[],
  answer: AttemptAnswerRecord,
  streak: number,
): void {
  trace.push({
    questionId: answer.questionId,
    difficulty: answer.difficulty,
    isCorrect: answer.isCorrect,
    streak,
  });
}

function computeResult(
  mechanic: QuizMechanic,
  questions: Question[],
  answers: AttemptAnswerRecord[],
): AttemptResult {
  if (mechanic === 'personality_match') {
    return computeArchetypeResult(questions, answers);
  }
  const total = answers.length;
  const correct = answers.filter((a) => a.isCorrect === true).length;
  return {
    type: 'score',
    correct,
    total,
    percentage: total > 0 ? Math.round((correct / total) * 100) : 0,
  };
}

function computeArchetypeResult(
  questions: Question[],
  answers: AttemptAnswerRecord[],
): ArchetypeResult {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const weights: Record<string, number> = {};

  for (const answer of answers) {
    const question = byId.get(answer.questionId);
    if (!question) continue;
    const perOption = readWeights(question.archetypeWeights);
    const selected = perOption?.[answer.selectedOption];
    if (!selected) continue;
    for (const [archetype, weight] of Object.entries(selected)) {
      if (typeof weight !== 'number' || !Number.isFinite(weight)) continue;
      weights[archetype] = (weights[archetype] ?? 0) + weight;
    }
  }

  const ranked = Object.entries(weights).sort(
    ([aKey, aWeight], [bKey, bWeight]) => bWeight - aWeight || aKey.localeCompare(bKey),
  );
  return {
    type: 'archetype',
    archetype: ranked[0]?.[0] ?? null,
    weights,
  };
}
