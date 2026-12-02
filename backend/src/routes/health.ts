import type { FastifyPluginAsync } from 'fastify';
import { PingResponseSchema } from '../api/generated/schemas.gen';
import type { PingResponse } from '../api/generated/types.gen';

/**
 * Эндпоинты проверки доступности API.
 * Реализация соответствует контракту `Health` из api-contract/main.tsp.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/ping',
    {
      schema: {
        tags: ['Health'],
        summary: 'Проверка доступности API',
        description: 'Возвращает pong, если сервис работает.',
        response: {
          200: PingResponseSchema,
        },
      },
    },
    async (): Promise<PingResponse> => ({
      message: 'pong',
      timestamp: new Date().toISOString(),
    }),
  );
};
