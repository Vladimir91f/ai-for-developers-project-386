import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';

/** Тело ошибки контракта. */
type ErrorBody = {
  code: string;
  message: string;
  details?: { field: string; message: string }[];
};

test('POST с битым JSON отвечает 400 INVALID_JSON в едином теле ошибки', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({
    method: 'POST',
    url: '/bookings',
    headers: { 'content-type': 'application/json' },
    payload: '{"eventTypeId":',
  });

  assert.equal(response.statusCode, 400);

  const body = response.json() as ErrorBody;

  assert.equal(body.code, 'INVALID_JSON');
  assert.equal(typeof body.message, 'string');
});

test('неизвестный маршрут отвечает 404 NOT_FOUND в едином теле ошибки', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/no-such-route' });

  assert.equal(response.statusCode, 404);

  const body = response.json() as ErrorBody;

  assert.equal(body.code, 'NOT_FOUND');
  assert.equal(typeof body.message, 'string');
});

test('внутренняя ошибка отвечает 500 INTERNAL_ERROR без деталей исключения', async (t) => {
  const app = await buildApp({
    logger: false,
    preHandler: () => {
      throw new Error('внутренняя деталь, которую нельзя показывать гостю');
    },
  });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/ping' });

  assert.equal(response.statusCode, 500);

  const body = response.json() as ErrorBody;

  assert.equal(body.code, 'INTERNAL_ERROR');
  assert.equal(typeof body.message, 'string');
  assert.ok(!body.message.includes('внутренняя деталь'));
});
