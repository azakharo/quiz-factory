import { Type, type TSchema } from '@sinclair/typebox';

// Fastify-провайдер (@fastify/type-provider-typebox) резолвит типы через
// content-based Static из typebox 1.x — по JSON Schema-ключу `enum`.
// Прямой `Static` из @sinclair/typebox 0.34 — phantom-based: читает поле
// `static`, которого здесь нет, и выводит `unknown`. Фантом ниже даёт обоим
// резолверам один и тот же union значений enum.

/** JSON Schema-представление union из значений enum для вывода типов в Fastify. */
type EnumSchema<T extends readonly string[]> = TSchema & {
  enum: [...T];
  static: T[number];
};

/** TypeBox-union из значений enum: единый источник — сам enum, не ручной список. */
export function enumSchema<const T extends readonly string[]>(values: T): EnumSchema<T> {
  return Type.Union(values.map((value) => Type.Literal(value))) as unknown as EnumSchema<T>;
}
