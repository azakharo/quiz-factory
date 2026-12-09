/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** База HTTP-клиента. По умолчанию `/api` (Vite proxy в dev, Nginx в проде). */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
