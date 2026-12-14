import type { Booking } from './api/generated/types.gen';

/**
 * Запись занимает полуинтервал `[startsAt, endsAt)`, если она активна и
 * пересекается с ним. Касание границ пересечением не считается: записи встык
 * разрешены.
 */
function occupiesInterval(booking: Booking, startsAt: string, endsAt: string): boolean {
  return booking.status === 'active' && booking.startsAt < endsAt && startsAt < booking.endsAt;
}

/** Слот занят, если с ним пересекается хотя бы одна активная запись. */
export function isSlotTaken(
  bookings: readonly Booking[],
  startsAt: string,
  endsAt: string,
): boolean {
  return bookings.some((booking) => occupiesInterval(booking, startsAt, endsAt));
}
