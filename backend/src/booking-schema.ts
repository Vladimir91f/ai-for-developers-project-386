import { BookingStatusSchema } from './api/generated/schemas.gen';

/**
 * JSON-схема записи для сериализации Fastify.
 *
 * Сгенерированная `BookingSchema` ссылается на статус через `$ref`, а
 * сериализатор Fastify не разрешает такие ссылки без регистрации компонентов.
 * Поэтому статус берётся из сгенерированной `BookingStatusSchema` напрямую.
 */
export const bookingSchema = {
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
