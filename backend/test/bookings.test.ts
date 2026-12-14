import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FastifyRequest } from 'fastify';
import { buildApp } from '../src/app';
import type { Booking, CreateBookingRequest, EventType } from '../src/api/generated/types.gen';
import { createBooking } from '../src/store/bookings';
import { createAppStore } from '../src/store/app-store';

/** Воскресенье 4 января 2026: все слоты понедельника ещё в будущем. */
const sunday = '2026-01-04T09:00:00.000Z';

const introCall = {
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

const validRequest: CreateBookingRequest = {
  eventTypeId: introCall.id,
  startsAt: '2026-01-05T06:00:00.000Z',
  guestName: 'Анна Петрова',
  guestEmail: 'anna@example.com',
};

type App = Awaited<ReturnType<typeof buildApp>>;

/** Приложение с фиксированными часами и одним типом встречи на час. */
async function buildBookingsApp(now = sunday, eventTypes: readonly EventType[] = [introCall]) {
  const app = await buildApp({ logger: false, now: () => new Date(now) });

  for (const eventType of eventTypes) {
    await app.inject({ method: 'POST', url: '/admin/event-types', payload: eventType });
  }

  return app;
}

/** Создаёт запись через публичный API. */
async function book(app: App, request: Partial<CreateBookingRequest> = {}) {
  return app.inject({
    method: 'POST',
    url: '/bookings',
    payload: { ...validRequest, ...request },
  });
}

/**
 * Барьер: удерживает запросы на создание записи, пока их не наберётся `expected`.
 *
 * Без барьера `POST` с телом стартует в разных макрозадачах: микрозадачи
 * вычищаются между ними, и гонка может остаться незамеченной.
 */
function bookingBarrier(expected: number) {
  let arrived = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  return async (request: FastifyRequest): Promise<void> => {
    if (request.method !== 'POST' || request.url !== '/bookings') {
      return;
    }

    arrived += 1;

    if (arrived === expected) {
      release();
    }

    await gate;
  };
}

test('POST /bookings создаёт активную запись со снимком типа и временем создания', async (t) => {
  const app = await buildBookingsApp();
  t.after(() => app.close());

  const response = await book(app);

  assert.equal(response.statusCode, 201);

  const booking = response.json() as Booking;

  assert.equal(booking.eventTypeId, 'intro-call');
  assert.equal(booking.eventTypeTitle, 'Знакомство');
  assert.equal(booking.durationMinutes, 60);
  assert.equal(booking.startsAt, '2026-01-05T06:00:00.000Z');
  assert.equal(booking.endsAt, '2026-01-05T07:00:00.000Z');
  assert.equal(booking.guestName, 'Анна Петрова');
  assert.equal(booking.guestEmail, 'anna@example.com');
  assert.equal(booking.status, 'active');
  assert.equal(booking.createdAt, sunday);
  assert.equal(typeof booking.id, 'string');
  assert.ok(booking.id.length > 0);
});

test('POST /bookings скрывает созданную запись из доступности', async (t) => {
  const app = await buildBookingsApp();
  t.after(() => app.close());

  await book(app);

  const availability = (
    await app.inject({ method: 'GET', url: '/event-types/intro-call/availability' })
  ).json() as { days: { date: string; slots: { startsAt: string }[] }[] };

  const monday = availability.days.find((day) => day.date === '2026-01-05');
  assert.ok(monday);
  assert.ok(!monday.slots.some((slot) => slot.startsAt === '2026-01-05T06:00:00.000Z'));
  assert.ok(monday.slots.some((slot) => slot.startsAt === '2026-01-05T07:00:00.000Z'));
});

test('POST /bookings отвечает 409 SLOT_TAKEN на занятый слот того же типа', async (t) => {
  const app = await buildBookingsApp();
  t.after(() => app.close());

  assert.equal((await book(app)).statusCode, 201);

  const conflict = await book(app, { guestName: 'Иван Петров', guestEmail: 'ivan@example.com' });

  assert.equal(conflict.statusCode, 409);
  assert.equal((conflict.json() as { code: string }).code, 'SLOT_TAKEN');
});

test('POST /bookings отвечает 409 SLOT_TAKEN при пересечении с записью другого типа', async (t) => {
  const app = await buildBookingsApp(sunday, [introCall, deepDive]);
  t.after(() => app.close());

  assert.equal((await book(app)).statusCode, 201);

  // 09:30–10:00 по Москве пересекается с 09:00–10:00 другого типа.
  const conflict = await book(app, {
    eventTypeId: 'deep-dive',
    startsAt: '2026-01-05T06:30:00.000Z',
  });

  assert.equal(conflict.statusCode, 409);
  assert.equal((conflict.json() as { code: string }).code, 'SLOT_TAKEN');
});

test('POST /bookings разрешает запись встык с чужой записью другого типа', async (t) => {
  const app = await buildBookingsApp(sunday, [introCall, deepDive]);
  t.after(() => app.close());

  assert.equal((await book(app)).statusCode, 201);

  const adjacent = await book(app, {
    eventTypeId: 'deep-dive',
    startsAt: '2026-01-05T07:00:00.000Z',
  });

  assert.equal(adjacent.statusCode, 201);
  assert.equal((adjacent.json() as Booking).startsAt, '2026-01-05T07:00:00.000Z');
});

test('POST /bookings отвечает 400 VALIDATION_ERROR вне окна и не по сетке слотов', async (t) => {
  const app = await buildBookingsApp();
  t.after(() => app.close());

  // 19 января — за границей окна из 14 дней.
  const outsideWindow = await book(app, { startsAt: '2026-01-19T06:00:00.000Z' });
  assert.equal(outsideWindow.statusCode, 400);
  assert.equal((outsideWindow.json() as { code: string }).code, 'VALIDATION_ERROR');

  // 09:15 по Москве не совпадает с началом слота типа на час.
  const offGrid = await book(app, { startsAt: '2026-01-05T06:15:00.000Z' });
  assert.equal(offGrid.statusCode, 400);
});

test('POST /bookings отвечает 400 VALIDATION_ERROR на прошедший слот', async (t) => {
  // 12:30 по Москве в понедельник: слот 09:00 уже прошёл.
  const app = await buildBookingsApp('2026-01-05T09:30:00.000Z');
  t.after(() => app.close());

  const response = await book(app);

  assert.equal(response.statusCode, 400);
  assert.equal((response.json() as { code: string }).code, 'VALIDATION_ERROR');
});

test('POST /bookings отвечает 400 VALIDATION_ERROR на пустое имя и неверный email', async (t) => {
  const app = await buildBookingsApp();
  t.after(() => app.close());

  const emptyName = await book(app, { guestName: '' });
  assert.equal(emptyName.statusCode, 400);

  const badEmail = await book(app, { guestEmail: 'not-an-email' });
  assert.equal(badEmail.statusCode, 400);
  assert.equal((badEmail.json() as { code: string }).code, 'VALIDATION_ERROR');
});

test('POST /bookings отвечает 404 NOT_FOUND на неизвестный тип встречи', async (t) => {
  const app = await buildBookingsApp();
  t.after(() => app.close());

  const response = await book(app, { eventTypeId: 'unknown' });

  assert.equal(response.statusCode, 404);
  assert.equal((response.json() as { code: string }).code, 'NOT_FOUND');
});

test(
  'параллельные записи на один слот через API: ровно один 201, остальные 409 SLOT_TAKEN',
  { timeout: 5000 },
  async (t) => {
    const concurrency = 5;
    const app = await buildApp({
      logger: false,
      now: () => new Date(sunday),
      preHandler: bookingBarrier(concurrency),
    });
    t.after(() => app.close());

    assert.equal(
      (await app.inject({ method: 'POST', url: '/admin/event-types', payload: introCall }))
        .statusCode,
      201,
    );

    const responses = await Promise.all(
      Array.from({ length: concurrency }, (_, index) =>
        book(app, {
          guestName: `Гость ${index}`,
          guestEmail: `guest-${index}@example.com`,
        }),
      ),
    );

    const codes = responses.map((response) => response.statusCode);

    assert.equal(codes.filter((code) => code === 201).length, 1);
    assert.equal(codes.filter((code) => code === 409).length, concurrency - 1);
    assert.ok(
      responses
        .filter((response) => response.statusCode === 409)
        .every((response) => (response.json() as { code: string }).code === 'SLOT_TAKEN'),
    );

    const availability = (
      await app.inject({ method: 'GET', url: '/event-types/intro-call/availability' })
    ).json() as { days: { date: string; slots: { startsAt: string }[] }[] };

    const monday = availability.days.find((day) => day.date === '2026-01-05');
    assert.ok(monday);
    assert.ok(!monday.slots.some((slot) => slot.startsAt === '2026-01-05T06:00:00.000Z'));
  },
);

test('параллельные записи на один слот в хранилище: одна запись, остальные конфликт', async () => {
  const store = createAppStore({ now: () => new Date(sunday) });
  const concurrency = 5;

  const results = await Promise.all(
    Array.from({ length: concurrency }, (_, index) =>
      createBooking(store, introCall, {
        ...validRequest,
        guestName: `Гость ${index}`,
        guestEmail: `guest-${index}@example.com`,
      }),
    ),
  );

  assert.equal(results.filter((result) => result.outcome === 'created').length, 1);
  assert.equal(results.filter((result) => result.outcome === 'slot-taken').length, concurrency - 1);
  assert.equal(store.bookings.length, 1);
});
