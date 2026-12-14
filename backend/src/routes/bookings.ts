import type { FastifyPluginAsync } from 'fastify';
import { BookingStatusSchema, CreateBookingRequestSchema } from '../api/generated/schemas.gen';
import type {
  Booking,
  CreateBookingRequest,
  NotFoundError,
  SlotTaken,
  ValidationError,
} from '../api/generated/types.gen';
import {
  notFoundSchema,
  slotTakenSchema,
  toFieldValidationError,
  toNotFoundError,
  toSlotTakenError,
  validationErrorSchema,
} from '../errors';
import type { AppStore } from '../store/app-store';
import { createBooking } from '../store/bookings';

/**
 * JSON-схема записи для сериализации Fastify.
 *
 * Сгенерированная `BookingSchema` ссылается на статус через `$ref`, а
 * сериализатор Fastify не разрешает такие ссылки без регистрации компонентов.
 * Поэтому статус берётся из сгенерированной `BookingStatusSchema` напрямую.
 */
const bookingSchema = {
  type: 'object',
  required: [
    'id',
    'eventTypeId',
    'eventTypeTitle',
    'durationMinutes',
    'startsAt',
    'endsAt',
    'guestName',
    'guestEmail',
    'status',
    'createdAt',
  ],
  properties: {
    id: { type: 'string' },
    eventTypeId: { type: 'string' },
    eventTypeTitle: { type: 'string' },
    durationMinutes: { type: 'integer' },
    startsAt: { type: 'string', format: 'date-time' },
    endsAt: { type: 'string', format: 'date-time' },
    guestName: { type: 'string' },
    guestEmail: { type: 'string' },
    status: BookingStatusSchema,
    createdAt: { type: 'string', format: 'date-time' },
  },
} as const;

/**
 * Публичные эндпоинты записей.
 * Реализация соответствует контракту `Bookings` из api-contract/main.tsp.
 */
export function bookingsRoutes(store: AppStore): FastifyPluginAsync {
  return async (app) => {
    app.post(
      '/bookings',
      {
        schema: {
          tags: ['Bookings'],
          summary: 'Создать запись',
          description: 'Записывает гостя на свободный слот выбранного типа встречи.',
          body: CreateBookingRequestSchema,
          response: {
            201: bookingSchema,
            400: validationErrorSchema,
            404: notFoundSchema,
            409: slotTakenSchema,
          },
        },
      },
      async (request, reply): Promise<Booking | ValidationError | NotFoundError | SlotTaken> => {
        const body = request.body as CreateBookingRequest;
        const eventType = store.eventTypes.find((candidate) => candidate.id === body.eventTypeId);

        if (!eventType) {
          return reply
            .code(404)
            .send(toNotFoundError(`Тип встречи «${body.eventTypeId}» не найден.`));
        }

        const result = createBooking(store, eventType, body);

        switch (result.outcome) {
          case 'slot-unavailable':
            return reply.code(400).send(
              toFieldValidationError([
                {
                  field: 'startsAt',
                  message: 'Выберите время из списка свободных слотов.',
                },
              ]),
            );
          case 'slot-taken':
            return reply.code(409).send(toSlotTakenError());
          case 'created':
            return reply.code(201).send(result.booking);
        }
      },
    );
  };
}
