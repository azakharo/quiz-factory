import type { FastifyInstance } from 'fastify';
import { topicsModule } from './topics/index.js';
import { sourceMaterialsModule } from './source_materials/index.js';
import { quizzesModule } from './quizzes/index.js';
import { questionsModule } from './questions/index.js';
import { attemptsModule } from './attempts/index.js';
import { adaptationModule } from './adaptation/index.js';
import { playerModule } from './player/index.js';

/**
 * Регистрация всех доменных модулей приложения.
 *
 * Порядок регистрации не важен (у каждого свой префикс), но сохраняем
 * порядок, соответствующий модулю §3 плана реализации для удобства чтения.
 */
export async function registerModules(app: FastifyInstance): Promise<void> {
  await app.register(topicsModule);
  await app.register(sourceMaterialsModule);
  await app.register(quizzesModule);
  await app.register(questionsModule);
  await app.register(attemptsModule);
  await app.register(adaptationModule);
  await app.register(playerModule);
}
