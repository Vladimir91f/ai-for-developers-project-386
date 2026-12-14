import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';
import type {
  Booking,
  BookingList,
  CreateBookingRequest,
  EventType,
} from '../src/api/generated/types.gen';

/** Воскресенье 4 января 2026: все слоты понедельника ещё в будущем. */
const sunday = '2026-01-04T09:00:00.000Z';

const introCall: EventType = {
  id: 'intro-call',
  title: 'Знакомство',
  description: 'Короткий созвон, чтобы обсудить задачу.',
  durationMinutes: 60,
};

const deepDive: EventType = {
  id: 'deep-dive',
  title: 'Разбор задачи',
  description: 'Получасовой разбор.',
  durationMinutes: 30,
};

/** 09:00 по Москве в понедельник. */
const nineAm = '2026-01-05T06:00:00.000Z';

/** 10:00 по Москве в понедельник. */
const tenAm = '2026-01-05T07:00:00.000Z';

type App = Awaited<ReturnType<typeof buildApp>>;

/** Приложение с фиксированными часами и типами встреч на час и полчаса. */
async function buildAdminBookingsApp(
  now: Date | (() => Date) = new Date(sunday),
  eventTypes: readonly EventType[] = [introCall, deepDive],
) {
  const clock = typeof now === 'function' ? now : () => now;
  const app = await buildApp({ logger: false, now: clock });

  for (const eventType of eventTypes) {
    await app.inject({ method: 'POST', url: '/admin/event-types', payload: eventType });
  }

  return app;
}

/** Создаёт запись через публичный API и возвращает её тело. */
async function book(app: App, request: Partial<CreateBookingRequest> = {}): Promise<Booking> {
  const response = await app.inject({
    method: 'POST',
    url: '/bookings',
    payload: {
      eventTypeId: introCall.id,
      startsAt: nineAm,
      guestName: 'Анна Петрова',
      guestEmail: 'anna@example.com',
      ...request,
    },
  });

  assert.equal(response.statusCode, 201);

  return response.json() as Booking;
}

/** Читает предстоящие записи через админский API. */
async function listBookings(app: App): Promise<BookingList> {
  const response = await app.inject({ method: 'GET', url: '/admin/bookings' });

  assert.equal(response.statusCode, 200);

  return response.json() as BookingList;
}

/** Отменяет запись через админский API. */
async function cancelBooking(app: App, bookingId: string) {
  return app.inject({ method: 'POST', url: `/admin/bookings/${bookingId}/cancel` });
}

test('GET /admin/bookings отдаёт предстоящие записи по возрастанию начала', async (t) => {
  const app = await buildAdminBookingsApp();
  t.after(() => app.close());

  const later = await book(app, { startsAt: tenAm, guestName: 'Иван Петров' });
  const earlier = await book(app, { startsAt: nineAm });

  const list = await listBookings(app);

  assert.equal(list.timezone, 'Europe/Moscow');
  assert.deepEqual(
    list.bookings.map((booking) => booking.id),
    [earlier.id, later.id],
  );

  const [first] = list.bookings;

  assert.ok(first);
  assert.equal(first.guestName, 'Анна Петрова');
  assert.equal(first.guestEmail, 'anna@example.com');
  assert.equal(first.eventTypeTitle, 'Знакомство');
  assert.equal(first.durationMinutes, 60);
  assert.equal(first.startsAt, nineAm);
  assert.equal(first.endsAt, tenAm);
});

test('GET /admin/bookings объединяет записи разных типов встреч в один список', async (t) => {
  const app = await buildAdminBookingsApp();
  t.after(() => app.close());

  await book(app, { eventTypeId: deepDive.id, startsAt: tenAm });
  await book(app, { eventTypeId: introCall.id, startsAt: nineAm });

  const list = await listBookings(app);

  assert.deepEqual(
    list.bookings.map((booking) => [booking.eventTypeId, booking.startsAt]),
    [
      [introCall.id, nineAm],
      [deepDive.id, tenAm],
    ],
  );
});

test('GET /admin/bookings не показывает записи со стартом не в будущем', async (t) => {
  let now = new Date(sunday);
  const app = await buildAdminBookingsApp(() => now);
  t.after(() => app.close());

  await book(app, { startsAt: nineAm });

  assert.equal((await listBookings(app)).bookings.length, 1);

  // Старт записи наступил: предстоящей она больше не считается.
  now = new Date(nineAm);

  assert.deepEqual((await listBookings(app)).bookings, []);
});

test('POST /admin/bookings/{id}/cancel переводит запись в cancelled и освобождает слот', async (t) => {
  const app = await buildAdminBookingsApp();
  t.after(() => app.close());

  const booking = await book(app);

  const response = await cancelBooking(app, booking.id);

  assert.equal(response.statusCode, 200);

  const cancelled = response.json() as Booking;

  assert.equal(cancelled.id, booking.id);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal((await listBookings(app)).bookings.length, 0);

  const availability = (
    await app.inject({ method: 'GET', url: '/event-types/intro-call/availability' })
  ).json() as { days: { date: string; slots: { startsAt: string }[] }[] };

  const monday = availability.days.find((day) => day.date === '2026-01-05');
  assert.ok(monday);
  assert.ok(monday.slots.some((slot) => slot.startsAt === nineAm));
});

test('POST /admin/bookings/{id}/cancel отвечает 409 BOOKING_ALREADY_CANCELLED на повторную отмену', async (t) => {
  const app = await buildAdminBookingsApp();
  t.after(() => app.close());

  const booking = await book(app);

  assert.equal((await cancelBooking(app, booking.id)).statusCode, 200);

  const repeated = await cancelBooking(app, booking.id);

  assert.equal(repeated.statusCode, 409);
  assert.equal((repeated.json() as { code: string }).code, 'BOOKING_ALREADY_CANCELLED');
});

test('POST /admin/bookings/{id}/cancel отвечает 404 NOT_FOUND на неизвестную запись', async (t) => {
  const app = await buildAdminBookingsApp();
  t.after(() => app.close());

  const response = await cancelBooking(app, 'unknown-booking');

  assert.equal(response.statusCode, 404);
  assert.equal((response.json() as { code: string }).code, 'NOT_FOUND');
});

test('отменённая запись не мешает новому гостю занять освободившийся слот', async (t) => {
  const app = await buildAdminBookingsApp();
  t.after(() => app.close());

  const booking = await book(app);
  await cancelBooking(app, booking.id);

  const second = await book(app, { guestName: 'Иван Петров', guestEmail: 'ivan@example.com' });

  assert.equal(second.startsAt, nineAm);
  assert.equal((await listBookings(app)).bookings.length, 1);
});
