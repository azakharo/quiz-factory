import type { FastifyInstance, FastifyError, FastifyRequest, FastifyReply } from 'fastify';

/**
 * Единый error-handler (плагин Fastify).
 *
 * Преобразует ошибки в JSON-ответ единой формы:
 *   { error: { code: string, message: string, details?: unknown } }
 *
 * - 400 для ошибок валидации схемы (Fastify schema-validation errors).
 * - 404 для Not Found.
 * - 500 для остальных (с подробностями только вне production).
 *
 * Регистрируется через `app.setErrorHandler(...)`.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError, req: FastifyRequest, reply: FastifyReply) => {
    const statusCode =
      err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;

    // Ошибки валидации схемы Fastify (TypeBox/JSON Schema) приходят с
    // statusCode 400 и именем `FastifyError` / `ValidationError`.
    const isValidationError =
      statusCode === 400 && (err.name === 'ValidationError' || err.validation != null);

    const code = isValidationError
      ? 'VALIDATION_ERROR'
      : statusCode === 404
        ? 'NOT_FOUND'
        : statusCode >= 500
          ? 'INTERNAL_ERROR'
          : 'ERROR';

    const payload: {
      error: { code: string; message: string; details?: unknown };
    } = {
      error: {
        code,
        message: isValidationError ? 'Request validation failed' : err.message,
      },
    };

    if (
      process.env['NODE_ENV'] !== 'production' &&
      payload.error.details === undefined &&
      err.validation != null
    ) {
      payload.error.details = err.validation;
    }

    if (statusCode >= 500) {
      app.log.error({ err, reqId: req.id }, 'Request failed');
    } else {
      app.log.warn({ err, reqId: req.id }, 'Request error');
    }

    void reply.status(statusCode).send(payload);
  });

  // 404 для несопоставленных маршрутов.
  app.setNotFoundHandler((_req, reply) => {
    void reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
}
