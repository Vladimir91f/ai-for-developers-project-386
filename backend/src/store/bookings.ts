import { randomUUID } from 'node:crypto';
import type { Booking, CreateBookingRequest, EventType } from '../api/generated/types.gen';
import { buildAvailability } from '../availability/slots';
import type { AppStore } from './app-store';

/** Итог попытки создать запись. */
export type CreateBookingResult =
  | { outcome: 'created'; booking: Booking }
  | { outcome: 'slot-unavailable' }
  | { outcome: 'slot-taken' };

/** Полуинтервалы [startsAt, endsAt) пересекаются; касание границ — не пересечение. */
function overlaps(booking: Booking, startsAt: string, endsAt: string): boolean {
  return booking.status === 'active' && booking.startsAt < endsAt && startsAt < booking.endsAt;
}

/**
 * Создаёт запись, если запрошенный старт совпадает с доступным слотом, а время
 * свободно от активных записей любого типа встречи.
 *
 * Проверка пересечения и вставка идут в одной синхронной функции без `await`:
 * в одном процессе Node.js это атомарный критический участок, и второй запрос
 * увидит уже вставленную первую запись.
 */
export function createBooking(
  store: AppStore,
  eventType: EventType,
  request: CreateBookingRequest,
): CreateBookingResult {
  // Слоты без учёта занятости: проверяются окно, рабочие часы и сетка шага.
  const scheduled = buildAvailability({
    eventType,
    schedule: store.schedule,
    timezone: store.owner.timezone,
    now: store.now(),
    bookings: [],
  });

  const requestedStart = Date.parse(request.startsAt);
  const slot = scheduled.days
    .flatMap((day) => day.slots)
    .find((candidate) => Date.parse(candidate.startsAt) === requestedStart);

  if (!slot) {
    return { outcome: 'slot-unavailable' };
  }

  // Критический участок: проверка и вставка синхронны, без `await` между ними.
  if (store.bookings.some((booking) => overlaps(booking, slot.startsAt, slot.endsAt))) {
    return { outcome: 'slot-taken' };
  }

  const booking: Booking = {
    id: randomUUID(),
    eventTypeId: eventType.id,
    eventTypeTitle: eventType.title,
    durationMinutes: eventType.durationMinutes,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    guestName: request.guestName,
    guestEmail: request.guestEmail,
    status: 'active',
    createdAt: store.now().toISOString(),
  };

  store.bookings.push(booking);

  return { outcome: 'created', booking };
}
