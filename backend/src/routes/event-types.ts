import type { FastifyPluginAsync } from 'fastify';
import { EventTypeSchema } from '../api/generated/schemas.gen';
import type { EventType } from '../api/generated/types.gen';
import type { AppStore } from '../store/app-store';

/**
 * Публичные эндпоинты типов встреч.
 * Реализация соответствует контракту `EventTypes` из api-contract/main.tsp.
 */
export function eventTypesRoutes(store: AppStore): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/event-types',
      {
        schema: {
          tags: ['Event types'],
          summary: 'Список типов встреч',
          description: 'Типы встреч, опубликованные владельцем календаря.',
          response: {
            200: { type: 'array', items: EventTypeSchema },
          },
        },
      },
      async (): Promise<EventType[]> => store.eventTypes,
    );
  };
}
