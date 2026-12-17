import { Type, type TSchema } from '@sinclair/typebox';

// Fastify-провайдер выводит типы из JSON Schema-ключей (`enum`), а не из
// phantom-типов @sinclair/typebox, поэтому возвращаем пересечение с `enum`.

/** JSON Schema-представление union из значений enum для вывода типов в Fastify. */
type EnumSchema<T extends readonly string[]> = TSchema & { enum: [...T] };

/** TypeBox-union из значений enum: единый источник — сам enum, не ручной список. */
export function enumSchema<const T extends readonly string[]>(values: T): EnumSchema<T> {
  return Type.Union(values.map((value) => Type.Literal(value))) as unknown as EnumSchema<T>;
}
