import type { FastifyPluginAsync } from 'fastify';
import { EventTypeSchema } from '../api/generated/schemas.gen';
import type { EventType, EventTypeIdTaken } from '../api/generated/types.gen';
import { eventTypeIdTakenSchema, toFieldValidationError, validationErrorSchema } from '../errors';
import type { AppStore } from '../store/app-store';

/**
 * Админские эндпоинты типов встреч.
 * Реализация соответствует контракту `AdminEventTypes` из api-contract/main.tsp.
 */
export function adminEventTypesRoutes(store: AppStore): FastifyPluginAsync {
  return async (app) => {
    app.post(
      '/admin/event-types',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Создать тип встречи',
          description: 'Добавляет новый тип встречи в календарь владельца.',
          body: EventTypeSchema,
          response: {
            201: EventTypeSchema,
            400: validationErrorSchema,
            409: eventTypeIdTakenSchema,
          },
        },
      },
      async (request, reply): Promise<EventType> => {
        const eventType = request.body as EventType;

        if (eventType.durationMinutes % 5 !== 0) {
          return reply.code(400).send(
            toFieldValidationError([
              {
                field: 'durationMinutes',
                message: 'Длительность должна быть кратна 5 минутам.',
              },
            ]),
          );
        }

        // Проверка и вставка синхронны: второй запрос увидит первую запись.
        if (store.eventTypes.some((existing) => existing.id === eventType.id)) {
          return reply.code(409).send({
            code: 'EVENT_TYPE_ID_TAKEN',
            message: `Тип встречи «${eventType.id}» уже существует.`,
          } satisfies EventTypeIdTaken);
        }

        store.eventTypes.push(eventType);

        return reply.code(201).send(eventType);
      },
    );
  };
}
