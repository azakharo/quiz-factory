import { createRequire } from 'node:module';

interface TlsWithSystemCa {
  getCACertificates?: (type: 'default' | 'system' | 'bundled') => string[];
  setDefaultCACertificates?: (certs: string[]) => void;
}

const nodeRequire = createRequire(import.meta.url);
const tls = nodeRequire('node:tls') as TlsWithSystemCa;

/**
 * Node по умолчанию не использует системное хранилище сертификатов.
 * В сетях с TLS-инспекцией (VPN, антивирус, корпоративный прокси) это даёт
 * `SELF_SIGNED_CERT_IN_CHAIN`. Добавляем системные корни, если runtime умеет
 * (Node >= 22.15); на старых версиях тихо пропускаем.
 */
export function enableSystemCACertificates(): void {
  const { getCACertificates, setDefaultCACertificates } = tls;
  if (!getCACertificates || !setDefaultCACertificates) return;
  try {
    const system = getCACertificates('system');
    if (system.length === 0) return;
    setDefaultCACertificates([...getCACertificates('default'), ...system]);
  } catch {
    // Runtime без поддержки system CA — оставляем стандартное поведение.
  }
}

enableSystemCACertificates();
