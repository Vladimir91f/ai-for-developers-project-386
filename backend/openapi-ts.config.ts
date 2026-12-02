import { defineConfig } from '@hey-api/openapi-ts';

/**
 * Генерация типов и JSON Schema для Fastify из контракта OpenAPI 3.1.
 * Источник: api-contract/tsp-output/openapi.yaml (см. `mise run contract`).
 */
export default defineConfig({
  input: '../api-contract/tsp-output/openapi.yaml',
  output: 'src/api/generated',
  plugins: ['@hey-api/typescript', '@hey-api/schemas'],
});
