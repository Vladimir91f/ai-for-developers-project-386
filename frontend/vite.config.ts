import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Прокси в dev-режиме: запросы к API уходят на бэкенд (Fastify).
// Адрес бэкенда задаётся переменной BACKEND_ORIGIN (см. .env.example).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendOrigin = env.BACKEND_ORIGIN || 'http://localhost:3000';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/ping': backendOrigin,
        '/event-types': backendOrigin,
        '/bookings': backendOrigin,
        '/admin': backendOrigin,
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
