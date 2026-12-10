import './system-ca.js';
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Загрузка переменных окружения из единственного `.env` в корне репозитория.
 *
 * `dotenv/config` ищет `.env` относительно текущей рабочей папки процесса.
 * Backend запускается с cwd=`apps/api` (npm workspace), поэтому дефолтный
 * поиск не находил корневой `.env`. Здесь путь вычисляется от расположения
 * модуля (`apps/api/src/config`), а не от cwd, — конфиг одинаково работает
 * при запуске из корня, из `apps/api` и из тестов.
 *
 * Импортируется первым в каждом server-side entrypoint до чтения env.
 */
const moduleDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(moduleDir, '../../../..');

config({ path: resolve(repoRoot, '.env') });
