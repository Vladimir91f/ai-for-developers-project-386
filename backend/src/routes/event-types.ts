import type { FastifyPluginAsync } from 'fastify';
import { AvailabilitySlotSchema, EventTypeSchema } from '../api/generated/schemas.gen';
import type { Availability, EventType, NotFoundError } from '../api/generated/types.gen';
import { buildAvailability } from '../availability/slots';
import { notFoundSchema, toNotFoundError } from '../errors';
import type { AppStore } from '../store/app-store';

/**
 * JSON-схема доступности для сериализации Fastify.
 *
 * Сгенерированная `AvailabilitySchema` ссылается на дни через `$ref`, а
 * сериализатор Fastify не разрешает такие ссылки без регистрации компонентов.
 * Поэтому схема собирается из сгенерированной `AvailabilitySlotSchema`.
 */
const availabilitySchema = {
  type: 'object',
  required: ['timezone', 'days'],
  properties: {
    timezone: { type: 'string' },
    days: {
      type: 'array',
      items: {
        type: 'object',
        required: ['date', 'slots'],
        properties: {
          date: { type: 'string', format: 'date' },
          slots: { type: 'array', items: AvailabilitySlotSchema },
        },
      },
    },
  },
} as const;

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

    app.get(
      '/event-types/:eventTypeId/availability',
      {
        schema: {
          tags: ['Event types'],
          summary: 'Свободные слоты типа встречи',
          description: 'Свободные слоты на 14 календарных дней в часовом поясе владельца.',
          params: {
            type: 'object',
            required: ['eventTypeId'],
            properties: { eventTypeId: { type: 'string' } },
          },
          response: {
            200: availabilitySchema,
            404: notFoundSchema,
          },
        },
      },
      async (request, reply): Promise<Availability | NotFoundError> => {
        const { eventTypeId } = request.params as { eventTypeId: string };
        const eventType = store.eventTypes.find((candidate) => candidate.id === eventTypeId);

        if (!eventType) {
          return reply.code(404).send(toNotFoundError(`Тип встречи «${eventTypeId}» не найден.`));
        }

        return buildAvailability({
          eventType,
          schedule: store.schedule,
          timezone: store.owner.timezone,
          now: store.now(),
          bookings: store.bookings,
        });
      },
    );
  };
}
