import type { FastifyPluginAsync } from 'fastify';
import type {
  Booking,
  BookingAlreadyCancelled,
  BookingList,
  NotFoundError,
} from '../api/generated/types.gen';
import { bookingSchema } from '../booking-schema';
import {
  bookingAlreadyCancelledSchema,
  notFoundSchema,
  toBookingAlreadyCancelledError,
  toNotFoundError,
} from '../errors';
import type { AppStore } from '../store/app-store';
import { cancelBooking, listUpcomingBookings } from '../store/bookings';

/** JSON-схема списка предстоящих записей для сериализации Fastify. */
const bookingListSchema = {
  type: 'object',
  required: ['timezone', 'bookings'],
  properties: {
    timezone: { type: 'string' },
    bookings: { type: 'array', items: bookingSchema },
  },
} as const;

/** Путь отмены записи: параметр пути `bookingId`. */
type BookingParams = { bookingId: string };

/**
 * Админские эндпоинты записей: предстоящие записи и отмена.
 * Реализация соответствует контракту `AdminBookings` из api-contract/main.tsp.
 */
export function adminBookingsRoutes(store: AppStore): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/admin/bookings',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Предстоящие записи',
          description:
            'Активные записи всех типов встреч со стартом в будущем, отсортированные по началу.',
          response: {
            200: bookingListSchema,
          },
        },
      },
      async (): Promise<BookingList> => ({
        timezone: store.owner.timezone,
        bookings: listUpcomingBookings(store),
      }),
    );

    app.post(
      '/admin/bookings/:bookingId/cancel',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Отменить запись',
          description: 'Переводит запись в статус cancelled и освобождает её слот.',
          response: {
            200: bookingSchema,
            404: notFoundSchema,
            409: bookingAlreadyCancelledSchema,
          },
        },
      },
      async (request, reply): Promise<Booking | NotFoundError | BookingAlreadyCancelled> => {
        const { bookingId } = request.params as BookingParams;
        const result = cancelBooking(store, bookingId);

        switch (result.outcome) {
          case 'not-found':
            return reply.code(404).send(toNotFoundError(`Запись «${bookingId}» не найдена.`));
          case 'already-cancelled':
            return reply.code(409).send(toBookingAlreadyCancelledError());
          case 'cancelled':
            return reply.code(200).send(result.booking);
        }
      },
    );
  };
}
