import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';

/**
 * Подключение TypeBox как провайдера JSON Schema-валидации.
 *
 * Позволяет описывать request/response-схемы через `Type.Object(...)` из
 * `@sinclair/typebox` прямо в роутах. После вызова `app.withTypeProvider()`
 * схемы валидируются автоматически и типы ответа выводятся статически.
 */
export function registerSchemaProvider(app: FastifyInstance): void {
  // Побочный эффект вызова — Fastify подхватывает TypeBox как провайдер
  // схем для всех зарегистрированных роутов.
  void app.withTypeProvider<TypeBoxTypeProvider>();
}
