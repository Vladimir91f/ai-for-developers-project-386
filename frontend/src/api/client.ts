import { createClient, createConfig } from './generated/client';

/**
 * Настроенный клиент API.
 *
 * baseUrl берётся из переменной окружения VITE_API_BASE_URL.
 * По умолчанию пусто — запросы идут на тот же origin (в dev работает
 * прокси Vite из vite.config.ts).
 */
export const apiClient = createClient(
  createConfig({
    baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  }),
);
