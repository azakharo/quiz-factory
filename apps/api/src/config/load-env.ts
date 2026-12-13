import './system-ca.js';
import { config } from 'dotenv';
import { setDefaultResultOrder } from 'node:dns';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Node по умолчанию пробует IPv6-адреса раньше IPv4. На сетях с «чёрной дырой»
 * IPv6 (частая история с VPN/провайдерами) соединение к dns-имени с AAAA-записью
 * (habrastorage.org, habr.com) висит до connect-timeout, хотя IPv4 отвечает за
 * сотни миллисекунд. `fetch` в discovery и `validating_media` из-за этого считали
 * доступный URL недоступным.
 */
setDefaultResultOrder('ipv4first');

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
