import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';

/** Понедельник 5 января 2026, 09:00 в часовом поясе Europe/Moscow. */
const mondayMorning = '2026-01-05T06:00:00.000Z';

const introCall = {
  id: 'intro-call',
  title: 'Знакомство',
  description: 'Короткий созвон, чтобы обсудить задачу.',
  durationMinutes: 60,
};

type AvailabilityBody = {
  timezone: string;
  days: {
    date: string;
    slots: { startsAt: string; endsAt: string }[];
  }[];
};

/** Приложение с фиксированными часами и одним типом встречи на час. */
async function buildAvailabilityApp(now = mondayMorning) {
  const app = await buildApp({ logger: false, now: () => new Date(now) });

  await app.inject({ method: 'POST', url: '/admin/event-types', payload: introCall });

  return app;
}

/** Создаёт запись через публичный API. */
async function book(
  app: Awaited<ReturnType<typeof buildApp>>,
  eventTypeId: string,
  startsAt: string,
): Promise<number> {
  const response = await app.inject({
    method: 'POST',
    url: '/bookings',
    payload: {
      eventTypeId,
      startsAt,
      guestName: 'Анна Петрова',
      guestEmail: 'anna@example.com',
    },
  });

  return response.statusCode;
}

/** Создаёт дополнительный тип встречи с другой длительностью. */
async function createEventType(
  app: Awaited<ReturnType<typeof buildApp>>,
  eventType: { id: string; durationMinutes: number },
): Promise<void> {
  await app.inject({
    method: 'POST',
    url: '/admin/event-types',
    payload: {
      ...introCall,
      id: eventType.id,
      durationMinutes: eventType.durationMinutes,
    },
  });
}

/** Моменты начала слотов указанного дня в UTC. */
function slotStarts(body: AvailabilityBody, date: string): string[] {
  const day = body.days.find((candidate) => candidate.date === date);
  assert.ok(day, `в окне нет дня ${date}`);

  return day.slots.map((slot) => slot.startsAt);
}

test('GET /event-types/{id}/availability отвечает 404 NOT_FOUND для неизвестного типа', async (t) => {
  const app = await buildAvailabilityApp();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'GET',
    url: '/event-types/unknown/availability',
  });

  assert.equal(response.statusCode, 404);

  const body = response.json() as { code: string; message: string };
  assert.equal(body.code, 'NOT_FOUND');
  assert.equal(typeof body.message, 'string');
});

test('GET /event-types/{id}/availability отдаёт 14 дней, начиная с сегодняшнего в поясе владельца', async (t) => {
  // 00:30 по Москве: по UTC это ещё предыдущий день, окно должно начинаться с 5 января.
  const app = await buildAvailabilityApp('2026-01-04T21:30:00.000Z');
  t.after(() => app.close());

  const response = await app.inject({
    method: 'GET',
    url: '/event-types/intro-call/availability',
  });

  assert.equal(response.statusCode, 200);

  const body = response.json() as AvailabilityBody;

  assert.equal(body.timezone, 'Europe/Moscow');
  assert.equal(body.days.length, 14);
  assert.equal(body.days[0]?.date, '2026-01-05');
  assert.equal(body.days[13]?.date, '2026-01-18');

  assert.deepEqual(
    body.days.map((day) => day.date),
    [
      '2026-01-05',
      '2026-01-06',
      '2026-01-07',
      '2026-01-08',
      '2026-01-09',
      '2026-01-10',
      '2026-01-11',
      '2026-01-12',
      '2026-01-13',
      '2026-01-14',
      '2026-01-15',
      '2026-01-16',
      '2026-01-17',
      '2026-01-18',
    ],
  );

  // 6 января — вторник, слоты идут с 09:00 до 18:00 по Москве, то есть с 06:00 UTC.
  const tuesday = body.days[1];
  assert.equal(tuesday?.slots[0]?.startsAt, '2026-01-06T06:00:00.000Z');
  assert.equal(tuesday?.slots[0]?.endsAt, '2026-01-06T07:00:00.000Z');
  assert.equal(tuesday?.slots.at(-1)?.endsAt, '2026-01-06T15:00:00.000Z');

  // Суббота и воскресенье — нерабочие дни.
  assert.deepEqual(body.days[5]?.slots, []);
  assert.deepEqual(body.days[6]?.slots, []);
});

test('GET /event-types/{id}/availability не предлагает прошедшие старты и старт ровно «сейчас»', async (t) => {
  // 12:30 по Москве: слоты 09:00–12:00 уже прошли, ближайший — 13:00.
  const evening = await buildAvailabilityApp('2026-01-05T09:30:00.000Z');
  t.after(() => evening.close());

  const eveningBody = (
    await evening.inject({ method: 'GET', url: '/event-types/intro-call/availability' })
  ).json() as AvailabilityBody;

  assert.deepEqual(slotStarts(eveningBody, '2026-01-05')[0], '2026-01-05T10:00:00.000Z');

  // Ровно 10:00 по Москве: старт 10:00 не предлагается, следующий — 11:00.
  const exactlyTen = await buildAvailabilityApp('2026-01-05T07:00:00.000Z');
  t.after(() => exactlyTen.close());

  const exactlyTenBody = (
    await exactlyTen.inject({ method: 'GET', url: '/event-types/intro-call/availability' })
  ).json() as AvailabilityBody;

  assert.deepEqual(slotStarts(exactlyTenBody, '2026-01-05')[0], '2026-01-05T08:00:00.000Z');
});

test('GET /event-types/{id}/availability строит слоты от начала интервала с шагом в длительность', async (t) => {
  // Воскресенье: все слоты понедельника ещё в будущем.
  const app = await buildAvailabilityApp('2026-01-04T09:00:00.000Z');
  t.after(() => app.close());

  await createEventType(app, { id: 'forty-five', durationMinutes: 45 });
  await createEventType(app, { id: 'half-hour', durationMinutes: 30 });

  await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: {
      intervals: [
        { weekday: 1, startTime: '09:00', endTime: '11:00' },
        { weekday: 2, startTime: '09:00', endTime: '10:20' },
      ],
    },
  });

  const fortyFive = (
    await app.inject({ method: 'GET', url: '/event-types/forty-five/availability' })
  ).json() as AvailabilityBody;

  // Шаг 45 минут: 09:00 и 09:45; 10:30 не помещается в 09:00–11:00.
  assert.deepEqual(slotStarts(fortyFive, '2026-01-05'), [
    '2026-01-05T06:00:00.000Z',
    '2026-01-05T06:45:00.000Z',
  ]);

  const halfHour = (
    await app.inject({ method: 'GET', url: '/event-types/half-hour/availability' })
  ).json() as AvailabilityBody;

  // Слот должен целиком помещаться в интервал: 10:00–10:30 выходит за 10:20.
  assert.deepEqual(slotStarts(halfHour, '2026-01-06'), [
    '2026-01-06T06:00:00.000Z',
    '2026-01-06T06:30:00.000Z',
  ]);
});

test('GET /event-types/{id}/availability учитывает несколько интервалов одного дня', async (t) => {
  const app = await buildAvailabilityApp('2026-01-04T09:00:00.000Z');
  t.after(() => app.close());

  await createEventType(app, { id: 'half-hour', durationMinutes: 30 });

  await app.inject({
    method: 'PUT',
    url: '/admin/schedule',
    payload: {
      intervals: [
        { weekday: 1, startTime: '09:00', endTime: '10:00' },
        { weekday: 1, startTime: '11:00', endTime: '12:00' },
      ],
    },
  });

  const body = (
    await app.inject({ method: 'GET', url: '/event-types/half-hour/availability' })
  ).json() as AvailabilityBody;

  assert.deepEqual(slotStarts(body, '2026-01-05'), [
    '2026-01-05T06:00:00.000Z',
    '2026-01-05T06:30:00.000Z',
    '2026-01-05T08:00:00.000Z',
    '2026-01-05T08:30:00.000Z',
  ]);
});

test('GET /event-types/{id}/availability скрывает занятые слоты любого типа', async (t) => {
  const app = await buildAvailabilityApp();
  t.after(() => app.close());

  await createEventType(app, { id: 'another-type', durationMinutes: 60 });

  // Вторник, 09:00 по Москве: запись выбранного типа.
  assert.equal(await book(app, 'intro-call', '2026-01-06T06:00:00.000Z'), 201);
  // Вторник, 13:00 по Москве: запись другого типа тоже занимает время.
  assert.equal(await book(app, 'another-type', '2026-01-06T10:00:00.000Z'), 201);

  const body = (
    await app.inject({ method: 'GET', url: '/event-types/intro-call/availability' })
  ).json() as AvailabilityBody;

  // 09:00 занято своей записью; 10:00 начинается ровно в её конец и свободно.
  // 13:00 занято записью другого типа, поэтому в списке его нет.
  assert.deepEqual(slotStarts(body, '2026-01-06'), [
    '2026-01-06T07:00:00.000Z',
    '2026-01-06T08:00:00.000Z',
    '2026-01-06T09:00:00.000Z',
    '2026-01-06T11:00:00.000Z',
    '2026-01-06T12:00:00.000Z',
    '2026-01-06T13:00:00.000Z',
    '2026-01-06T14:00:00.000Z',
  ]);
});
