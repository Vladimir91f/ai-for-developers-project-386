import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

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
      },
    },
  };
});
