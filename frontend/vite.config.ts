import type { IncomingMessage } from 'node:http';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Прокси dev-режима: запросы к API уходят на Fastify.
// Адрес задаётся переменной BACKEND_ORIGIN (см. .env.example).
// 127.0.0.1, а не localhost: на Windows localhost может разрешиться в IPv6
// и попасть в чужой сервис, занявший тот же порт.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendOrigin = env.BACKEND_ORIGIN || 'http://127.0.0.1:3000';

  // Навигация в браузере по /admin/event-types должна открыть SPA, а не API.
  // SDK шлёт Accept без text/html, поэтому его запросы уходят на бэкенд.
  const apiProxy = (target: string) => ({
    target,
    bypass: (req: IncomingMessage) =>
      req.headers.accept?.includes('text/html') ? '/index.html' : undefined,
  });

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/ping': apiProxy(backendOrigin),
        '/event-types': apiProxy(backendOrigin),
        '/bookings': apiProxy(backendOrigin),
        '/admin': apiProxy(backendOrigin),
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
