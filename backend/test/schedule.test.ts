import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';

/** Рабочее время по умолчанию: Пн–Пт 09:00–18:00 в поясе владельца. */
const defaultSchedule = {
  timezone: 'Europe/Moscow',
  intervals: [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    startTime: '09:00',
    endTime: '18:00',
  })),
};

test('GET /admin/schedule отдаёт сид Пн–Пт 09:00–18:00 в поясе Europe/Moscow', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/admin/schedule' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), defaultSchedule);
});

test('PUT /admin/schedule заменяет рабочее время целиком', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const intervals = [
    { weekday: 1, startTime: '10:00', endTime: '13:00' },
    { weekday: 1, startTime: '14:00', endTime: '19:00' },
    { weekday: 3, startTime: '08:30', endTime: '12:00' },
  ];

  const replaced = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: { intervals },
  });

  assert.equal(replaced.statusCode, 200);
  assert.deepEqual(replaced.json(), { timezone: 'Europe/Moscow', intervals });

  const read = await app.inject({ method: 'GET', url: '/admin/schedule' });

  assert.deepEqual(read.json(), { timezone: 'Europe/Moscow', intervals });
});

test('PUT /admin/schedule отклоняет интервал, где начало не раньше конца', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const invalidCases = [
    { weekday: 1, startTime: '18:00', endTime: '09:00' },
    { weekday: 2, startTime: '12:00', endTime: '12:00' },
  ];

  for (const interval of invalidCases) {
    const response = await app.inject({
      method: 'PUT',
      url: '/admin/schedule',
      payload: { intervals: [interval] },
    });

    assert.equal(response.statusCode, 400, `${interval.startTime}–${interval.endTime}`);

    const body = response.json() as {
      code: string;
      details?: { field: string; message: string }[];
    };
    assert.equal(body.code, 'VALIDATION_ERROR');
    assert.ok(body.details?.some((detail) => detail.field === 'intervals[0].endTime'));
  }

  const read = await app.inject({ method: 'GET', url: '/admin/schedule' });

  assert.deepEqual(read.json(), defaultSchedule, 'невалидная замена не меняет рабочее время');
});

test('PUT /admin/schedule запрещает пересечения внутри одного дня, но разрешает касание границ', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const overlapping = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: {
      intervals: [
        { weekday: 1, startTime: '09:00', endTime: '12:00' },
        { weekday: 1, startTime: '11:59', endTime: '15:00' },
      ],
    },
  });

  assert.equal(overlapping.statusCode, 400);

  const body = overlapping.json() as {
    code: string;
    details?: { field: string; message: string }[];
  };
  assert.equal(body.code, 'VALIDATION_ERROR');
  assert.ok(body.details?.some((detail) => detail.field === 'intervals[1].startTime'));

  const touching = [
    { weekday: 1, startTime: '09:00', endTime: '12:00' },
    { weekday: 1, startTime: '12:00', endTime: '18:00' },
    { weekday: 2, startTime: '09:00', endTime: '12:00' },
  ];

  const accepted = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: { intervals: touching },
  });

  assert.equal(accepted.statusCode, 200);
  assert.deepEqual(accepted.json(), { timezone: 'Europe/Moscow', intervals: touching });
});

test('PUT /admin/schedule отклоняет пустое рабочее время', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: { intervals: [] },
  });

  assert.equal(response.statusCode, 400);

  const body = response.json() as { code: string; details?: { field: string }[] };
  assert.equal(body.code, 'VALIDATION_ERROR');
  assert.ok(body.details?.some((detail) => detail.field === 'intervals'));
});

test('PUT /admin/schedule принимает границы суток 00:00 и 23:59', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const intervals = [{ weekday: 6, startTime: '00:00', endTime: '23:59' }];

  const response = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: { intervals },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { timezone: 'Europe/Moscow', intervals });
});

test('PUT /admin/schedule объясняет формат времени рядом с полем', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: { intervals: [{ weekday: 1, startTime: '24:00', endTime: '18:00' }] },
  });

  assert.equal(response.statusCode, 400);

  const body = response.json() as {
    code: string;
    details?: { field: string; message: string }[];
  };
  assert.equal(body.code, 'VALIDATION_ERROR');

  const detail = body.details?.find((candidate) => candidate.field === 'intervals[0].startTime');

  assert.equal(detail?.message, 'Время в формате HH:mm.');
});

test('PUT /admin/schedule отклоняет неверный день или формат времени', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const invalidCases = [
    {
      name: 'день 0',
      interval: { weekday: 0, startTime: '09:00', endTime: '18:00' },
      field: 'intervals[0].weekday',
    },
    {
      name: 'день 8',
      interval: { weekday: 8, startTime: '09:00', endTime: '18:00' },
      field: 'intervals[0].weekday',
    },
    {
      name: 'часы 24',
      interval: { weekday: 1, startTime: '24:00', endTime: '18:00' },
      field: 'intervals[0].startTime',
    },
    {
      name: 'минуты 60',
      interval: { weekday: 1, startTime: '09:00', endTime: '18:60' },
      field: 'intervals[0].endTime',
    },
    {
      name: 'без двоеточия',
      interval: { weekday: 1, startTime: '0900', endTime: '1800' },
      field: 'intervals[0].startTime',
    },
  ];

  for (const testCase of invalidCases) {
    const response = await app.inject({
      method: 'PUT',
      url: '/admin/schedule',
      payload: { intervals: [testCase.interval] },
    });

    assert.equal(response.statusCode, 400, testCase.name);

    const body = response.json() as { code: string; details?: { field: string }[] };
    assert.equal(body.code, 'VALIDATION_ERROR', testCase.name);
    assert.ok(
      body.details?.some((detail) => detail.field === testCase.field),
      `${testCase.name}: ожидалась деталь по полю ${testCase.field}`,
    );
  }
});

test('изменение рабочего времени не ломает существующие записи и не освобождает слот', async (t) => {
  const app = await buildApp({ logger: false, now: () => new Date('2026-01-05T06:00:00.000Z') });
  t.after(() => app.close());

  await app.inject({
    method: 'POST',
    url: '/admin/event-types',
    payload: {
      id: 'intro-call',
      title: 'Знакомство',
      description: 'Короткий созвон, чтобы обсудить задачу.',
      durationMinutes: 60,
    },
  });

  const startsAt = '2026-01-06T06:00:00.000Z';

  const created = await app.inject({
    method: 'POST',
    url: '/bookings',
    payload: {
      eventTypeId: 'intro-call',
      startsAt,
      guestName: 'Анна Петрова',
      guestEmail: 'anna@example.com',
    },
  });

  assert.equal(created.statusCode, 201);

  const replaced = await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: { intervals: [{ weekday: 2, startTime: '09:00', endTime: '12:00' }] },
  });

  assert.equal(replaced.statusCode, 200);

  const bookings = await app.inject({ method: 'GET', url: '/admin/bookings' });
  const list = bookings.json() as { bookings: { startsAt: string; status: string }[] };

  assert.deepEqual(
    list.bookings.map((booking) => ({ startsAt: booking.startsAt, status: booking.status })),
    [{ startsAt, status: 'active' }],
  );

  const availability = await app.inject({
    method: 'GET',
    url: '/event-types/intro-call/availability',
  });
  const body = availability.json() as {
    days: { date: string; slots: { startsAt: string }[] }[];
  };
  const tuesday = body.days.find((day) => day.date === '2026-01-06');

  assert.deepEqual(
    tuesday?.slots.map((slot) => slot.startsAt),
    ['2026-01-06T07:00:00.000Z', '2026-01-06T08:00:00.000Z'],
    'занятый слот не предлагается, остальные слоты дня остаются',
  );

  const conflict = await app.inject({
    method: 'POST',
    url: '/bookings',
    payload: {
      eventTypeId: 'intro-call',
      startsAt,
      guestName: 'Иван Петров',
      guestEmail: 'ivan@example.com',
    },
  });

  assert.equal(conflict.statusCode, 409);
  assert.equal((conflict.json() as { code: string }).code, 'SLOT_TAKEN');
});
