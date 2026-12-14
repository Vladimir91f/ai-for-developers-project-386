import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';
import type { CreateBookingRequest, EventType } from '../src/api/generated/types.gen';

/** Воскресенье 4 января 2026: слоты понедельника ещё в будущем. */
const sunday = '2026-01-04T09:00:00.000Z';

const quickCall: EventType = {
  id: 'quick-call',
  title: 'Быстрый звонок',
  description: 'Короткий созвон на полчаса.',
  durationMinutes: 30,
};

const deepDive: EventType = {
  id: 'deep-dive',
  title: 'Разбор задачи',
  description: 'Разбор задачи с деталями.',
  durationMinutes: 30,
};

type App = Awaited<ReturnType<typeof buildApp>>;

/** Приложение с фиксированными часами и двумя типами встреч по 30 минут. */
async function buildEditApp(eventTypes: readonly EventType[] = [quickCall, deepDive]) {
  const app = await buildApp({ logger: false, now: () => new Date(sunday) });

  for (const eventType of eventTypes) {
    await app.inject({ method: 'POST', url: '/admin/event-types', payload: eventType });
  }

  return app;
}

/** Создаёт запись на понедельник 5 января 2026, 09:00 по Москве. */
async function book(app: App, eventTypeId: string) {
  const request: CreateBookingRequest = {
    eventTypeId,
    startsAt: '2026-01-05T06:00:00.000Z',
    guestName: 'Анна Петрова',
    guestEmail: 'anna@example.com',
  };

  const response = await app.inject({ method: 'POST', url: '/bookings', payload: request });
  assert.equal(response.statusCode, 201);

  return response.json() as { id: string; eventTypeId: string; durationMinutes: number };
}

/** Старты слотов типа встречи в понедельник 5 января 2026. */
async function mondaySlots(app: App, eventTypeId: string): Promise<string[]> {
  const response = await app.inject({
    method: 'GET',
    url: `/event-types/${eventTypeId}/availability`,
  });
  const availability = response.json() as {
    days: { date: string; slots: { startsAt: string }[] }[];
  };
  const monday = availability.days.find((day) => day.date === '2026-01-05');

  assert.ok(monday, 'в окне доступности должен быть понедельник 5 января');

  return monday.slots.map((slot) => slot.startsAt);
}

test('PATCH /admin/event-types/{id} меняет название, описание и длительность', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  const updated: EventType = {
    id: 'quick-call',
    title: 'Быстрый созвон',
    description: 'Короткий созвон на 45 минут.',
    durationMinutes: 45,
  };

  const response = await app.inject({
    method: 'PATCH',
    url: '/admin/event-types/quick-call',
    payload: {
      title: updated.title,
      description: updated.description,
      durationMinutes: updated.durationMinutes,
    },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), updated);

  const list = await app.inject({ method: 'GET', url: '/event-types' });
  assert.deepEqual(list.json(), [updated, deepDive]);
});

test('PATCH /admin/event-types/{id} не меняет идентификатор и не создаёт дубликат', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'PATCH',
    url: '/admin/event-types/quick-call',
    payload: {
      id: 'deep-dive',
      title: 'Переименованный звонок',
      description: quickCall.description,
      durationMinutes: quickCall.durationMinutes,
    },
  });

  assert.equal(response.statusCode, 200);

  const updated = response.json() as EventType;
  assert.equal(updated.id, 'quick-call');
  assert.equal(updated.title, 'Переименованный звонок');

  const list = (await app.inject({ method: 'GET', url: '/event-types' })).json() as EventType[];
  assert.deepEqual(
    list.map((eventType) => eventType.id),
    ['quick-call', 'deep-dive'],
  );
  assert.deepEqual(
    list.find((eventType) => eventType.id === 'deep-dive'),
    deepDive,
  );
});

test('PATCH /admin/event-types/{id} валидирует те же поля, что создание', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  const valid = {
    title: quickCall.title,
    description: quickCall.description,
    durationMinutes: quickCall.durationMinutes,
  };

  const cases = [
    { name: 'пустое название', payload: { ...valid, title: '' }, field: 'title' },
    {
      name: 'длинное описание',
      payload: { ...valid, description: 'x'.repeat(1001) },
      field: 'description',
    },
    {
      name: 'длительность ниже минимума',
      payload: { ...valid, durationMinutes: 0 },
      field: 'durationMinutes',
    },
    {
      name: 'длительность выше максимума',
      payload: { ...valid, durationMinutes: 500 },
      field: 'durationMinutes',
    },
    {
      name: 'длительность не кратна пяти',
      payload: { ...valid, durationMinutes: 7 },
      field: 'durationMinutes',
    },
  ];

  for (const testCase of cases) {
    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/event-types/quick-call',
      payload: testCase.payload,
    });

    assert.equal(response.statusCode, 400, testCase.name);

    const body = response.json() as {
      code: string;
      message: string;
      details?: { field: string; message: string }[];
    };

    assert.equal(body.code, 'VALIDATION_ERROR', testCase.name);
    assert.equal(typeof body.message, 'string', testCase.name);
    assert.ok(
      body.details?.some((detail) => detail.field === testCase.field),
      `${testCase.name}: ожидалась деталь по полю ${testCase.field}`,
    );
  }

  const list = await app.inject({ method: 'GET', url: '/event-types' });
  assert.deepEqual(list.json(), [quickCall, deepDive]);
});

test('PATCH /admin/event-types/{id} с неизвестным id отвечает 404 NOT_FOUND', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'PATCH',
    url: '/admin/event-types/missing-type',
    payload: {
      title: 'Новый тип',
      description: 'Типа с таким идентификатором нет.',
      durationMinutes: 30,
    },
  });

  assert.equal(response.statusCode, 404);

  const body = response.json() as { code: string; message: string };
  assert.equal(body.code, 'NOT_FOUND');
  assert.equal(typeof body.message, 'string');
});

test('PATCH длительности не пересчитывает длительность существующей записи', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  const booking = await book(app, quickCall.id);
  assert.equal(booking.durationMinutes, 30);

  const patched = await app.inject({
    method: 'PATCH',
    url: '/admin/event-types/quick-call',
    payload: { title: quickCall.title, description: quickCall.description, durationMinutes: 60 },
  });
  assert.equal(patched.statusCode, 200);

  // Снимок записи по-прежнему 30 минут: слот 10:30 по Москве остаётся свободным.
  const slots = await mondaySlots(app, deepDive.id);
  assert.ok(!slots.includes('2026-01-05T06:00:00.000Z'), 'слот в начале записи занят');
  assert.ok(slots.includes('2026-01-05T06:30:00.000Z'), 'слот сразу после записи свободен');
});

test('DELETE /admin/event-types/{id} сохраняет записи и убирает тип из выдачи гостю', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  await book(app, quickCall.id);

  const deleted = await app.inject({ method: 'DELETE', url: '/admin/event-types/quick-call' });

  assert.equal(deleted.statusCode, 204);
  assert.equal(deleted.body, '');

  const list = await app.inject({ method: 'GET', url: '/event-types' });
  assert.deepEqual(list.json(), [deepDive]);

  const availability = await app.inject({
    method: 'GET',
    url: '/event-types/quick-call/availability',
  });
  assert.equal(availability.statusCode, 404);
  assert.equal((availability.json() as { code: string }).code, 'NOT_FOUND');

  // Запись удалённого типа продолжает занимать время в доступности других типов.
  const slots = await mondaySlots(app, deepDive.id);
  assert.ok(!slots.includes('2026-01-05T06:00:00.000Z'), 'запись удалённого типа занимает слот');
  assert.ok(slots.includes('2026-01-05T06:30:00.000Z'), 'снимок длительности сохранился');
});

test('DELETE /admin/event-types/{id} с неизвестным id отвечает 404 NOT_FOUND', async (t) => {
  const app = await buildEditApp();
  t.after(() => app.close());

  const response = await app.inject({ method: 'DELETE', url: '/admin/event-types/missing-type' });

  assert.equal(response.statusCode, 404);

  const body = response.json() as { code: string };
  assert.equal(body.code, 'NOT_FOUND');
});
