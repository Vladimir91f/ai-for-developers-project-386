import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';

test('GET /event-types возвращает пустой список, пока владелец не создал типы', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/event-types' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), []);
});

test('POST /admin/event-types создаёт тип встречи и публикует его гостям', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const eventType = {
    id: 'intro-call',
    title: 'Знакомство',
    description: 'Короткий созвон, чтобы обсудить задачу.',
    durationMinutes: 30,
  };

  const created = await app.inject({
    method: 'POST',
    url: '/admin/event-types',
    payload: eventType,
  });

  assert.equal(created.statusCode, 201);
  assert.deepEqual(created.json(), eventType);

  const list = await app.inject({ method: 'GET', url: '/event-types' });

  assert.deepEqual(list.json(), [eventType]);
});

test('GET /admin/event-types отдаёт типы встреч владельцу', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const empty = await app.inject({ method: 'GET', url: '/admin/event-types' });

  assert.equal(empty.statusCode, 200);
  assert.deepEqual(empty.json(), []);

  const eventType = {
    id: 'intro-call',
    title: 'Знакомство',
    description: 'Короткий созвон, чтобы обсудить задачу.',
    durationMinutes: 30,
  };

  await app.inject({ method: 'POST', url: '/admin/event-types', payload: eventType });

  const list = await app.inject({ method: 'GET', url: '/admin/event-types' });

  assert.deepEqual(list.json(), [eventType]);
});

test('POST /admin/event-types с занятым id отвечает 409 EVENT_TYPE_ID_TAKEN', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const eventType = {
    id: 'intro-call',
    title: 'Знакомство',
    description: 'Короткий созвон, чтобы обсудить задачу.',
    durationMinutes: 30,
  };

  await app.inject({ method: 'POST', url: '/admin/event-types', payload: eventType });
  const duplicate = await app.inject({
    method: 'POST',
    url: '/admin/event-types',
    payload: { ...eventType, title: 'Другое знакомство' },
  });

  assert.equal(duplicate.statusCode, 409);

  const body = duplicate.json() as { code: string; message: string };
  assert.equal(body.code, 'EVENT_TYPE_ID_TAKEN');
  assert.equal(typeof body.message, 'string');

  const list = await app.inject({ method: 'GET', url: '/event-types' });
  assert.equal((list.json() as unknown[]).length, 1);
});

test('POST /admin/event-types с невалидными данными отвечает 400 VALIDATION_ERROR', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const valid = {
    id: 'intro-call',
    title: 'Знакомство',
    description: 'Короткий созвон, чтобы обсудить задачу.',
    durationMinutes: 30,
  };

  const cases = [
    { name: 'slug', payload: { ...valid, id: 'Intro Call' }, field: 'id' },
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
  ];

  for (const testCase of cases) {
    const response = await app.inject({
      method: 'POST',
      url: '/admin/event-types',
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
  assert.deepEqual(list.json(), []);
});

test('POST /admin/event-types требует длительность, кратную 5 минутам', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({
    method: 'POST',
    url: '/admin/event-types',
    payload: {
      id: 'odd-duration',
      title: 'Странная встреча',
      description: 'Длительность не кратна пяти минутам.',
      durationMinutes: 7,
    },
  });

  assert.equal(response.statusCode, 400);

  const body = response.json() as { code: string; details?: { field: string }[] };
  assert.equal(body.code, 'VALIDATION_ERROR');
  assert.ok(body.details?.some((detail) => detail.field === 'durationMinutes'));
});

test('хранилище типов встреч создаётся на инстанс приложения', async (t) => {
  const first = await buildApp({ logger: false });
  const second = await buildApp({ logger: false });
  t.after(async () => {
    await first.close();
    await second.close();
  });

  await first.inject({
    method: 'POST',
    url: '/admin/event-types',
    payload: {
      id: 'only-in-first',
      title: 'Только в первом приложении',
      description: 'Второй инстанс не должен видеть этот тип.',
      durationMinutes: 15,
    },
  });

  const list = await second.inject({ method: 'GET', url: '/event-types' });

  assert.deepEqual(list.json(), []);
});
