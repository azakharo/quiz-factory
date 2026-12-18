import { Type } from '@sinclair/typebox';

/**
 * HTTP-схема ответа с ошибкой — единая форма из
 * `plugins/error-handler.ts`: `{ error: { code, message, details? } }`.
 *
 * Вынесена из модулей, потому что нужна во всех роутах с 4xx/5xx-ответами.
 */
export const ErrorShape = Type.Object({
  error: Type.Object({
    code: Type.String(),
    message: Type.String(),
    details: Type.Optional(Type.Unknown()),
  }),
});
