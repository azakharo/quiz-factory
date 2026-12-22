/**
 * HTTP-схемы и сериализация прохождений (Этап 7).
 *
 * Публичное представление вопроса НЕ содержит `correctOption`/`archetypeWeights`
 * — правильный ответ раскрывается только в ответе на сам вопрос.
 * `result` хранится в БД строкой (JSON или `in_progress`) и разбирается на
 * границе API.
 */

import { Type, type Static } from '@sinclair/typebox';
import { enumSchema } from '../../db/enum-schema.js';
import {
  difficultyEnum,
  quizMechanicEnum,
  type Question,
  type QuizAttempt,
  type QuizMechanic,
} from '../../db/schema.js';
import { parseAttemptResult, readAnswers, readTrace, type AnswerFeedback } from './service.js';

const DifficultySchema = enumSchema(difficultyEnum.enumValues);

const QuizMechanicSchema = enumSchema(quizMechanicEnum.enumValues);

export const AttemptQuestionSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  text: Type.String(),
  options: Type.Array(Type.String()),
  difficulty: DifficultySchema,
  mediaUrl: Type.Union([Type.String(), Type.Null()]),
});

const AttemptAnswerSchema = Type.Object({
  questionId: Type.String({ format: 'uuid' }),
  selectedOption: Type.Integer({ minimum: 0 }),
  isCorrect: Type.Union([Type.Boolean(), Type.Null()]),
  difficulty: DifficultySchema,
});

const DifficultyTraceSchema = Type.Object({
  questionId: Type.String({ format: 'uuid' }),
  difficulty: DifficultySchema,
  isCorrect: Type.Union([Type.Boolean(), Type.Null()]),
  streak: Type.Integer({ minimum: 0 }),
});

const ScoreResultSchema = Type.Object({
  type: Type.Literal('score'),
  correct: Type.Integer({ minimum: 0 }),
  total: Type.Integer({ minimum: 0 }),
  percentage: Type.Integer({ minimum: 0, maximum: 100 }),
});

const ArchetypeResultSchema = Type.Object({
  type: Type.Literal('archetype'),
  archetype: Type.Union([Type.String(), Type.Null()]),
  weights: Type.Record(Type.String(), Type.Number()),
});

export const AttemptResultSchema = Type.Union([ScoreResultSchema, ArchetypeResultSchema]);

export const StartAttemptResponse = Type.Object({
  attemptId: Type.String({ format: 'uuid' }),
  quizId: Type.String({ format: 'uuid' }),
  mechanic: QuizMechanicSchema,
  questions: Type.Array(AttemptQuestionSchema),
});

export const AnswerFeedbackResponse = Type.Object({
  attemptId: Type.String({ format: 'uuid' }),
  questionId: Type.String({ format: 'uuid' }),
  isCorrect: Type.Union([Type.Boolean(), Type.Null()]),
  correctOption: Type.Union([Type.Integer(), Type.Null()]),
  explanation: Type.Union([Type.String(), Type.Null()]),
  score: Type.Integer({ minimum: 0 }),
  streak: Type.Integer({ minimum: 0 }),
  nextQuestion: Type.Union([AttemptQuestionSchema, Type.Null()]),
  completed: Type.Boolean(),
  result: Type.Union([AttemptResultSchema, Type.Null()]),
});

export const AttemptDetailSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  quizId: Type.String({ format: 'uuid' }),
  mechanic: QuizMechanicSchema,
  status: Type.Union([Type.Literal('in_progress'), Type.Literal('completed')]),
  score: Type.Integer({ minimum: 0 }),
  answers: Type.Array(AttemptAnswerSchema),
  difficultyTrace: Type.Array(DifficultyTraceSchema),
  result: Type.Union([AttemptResultSchema, Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
});

/** Разбирает сохранённый `result`; `in_progress` → null. */
export { parseAttemptResult } from './service.js';

export function serializeAttemptQuestion(
  question: Question,
): Static<typeof AttemptQuestionSchema> {
  return {
    id: question.id,
    text: question.text,
    options: (question.options ?? []) as string[],
    difficulty: question.difficulty,
    mediaUrl: question.mediaUrl,
  };
}

export function serializeAttempt(
  attempt: QuizAttempt,
  mechanic: QuizMechanic,
): Static<typeof AttemptDetailSchema> {
  return {
    id: attempt.id,
    quizId: attempt.quizId,
    mechanic,
    status: (attempt.result === 'in_progress' ? 'in_progress' : 'completed') as
      | 'in_progress'
      | 'completed',
    score: attempt.score,
    answers: readAnswers(attempt.answers),
    difficultyTrace: readTrace(attempt.difficultyTrace),
    result: parseAttemptResult(attempt.result),
    createdAt: attempt.createdAt.toISOString(),
  };
}

export function serializeAnswerFeedback(
  attemptId: string,
  feedback: AnswerFeedback,
): Static<typeof AnswerFeedbackResponse> {
  return {
    attemptId,
    questionId: feedback.questionId,
    isCorrect: feedback.isCorrect,
    correctOption: feedback.correctOption,
    explanation: feedback.explanation,
    score: feedback.score,
    streak: feedback.streak,
    nextQuestion: feedback.nextQuestion ? serializeAttemptQuestion(feedback.nextQuestion) : null,
    completed: feedback.completed,
    result: feedback.result,
  };
}

export type SerializedAttempt = ReturnType<typeof serializeAttempt>;
export type SerializedAnswerFeedback = ReturnType<typeof serializeAnswerFeedback>;
export type SerializedAttemptQuestion = ReturnType<typeof serializeAttemptQuestion>;
