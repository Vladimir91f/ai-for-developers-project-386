import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';

test('GET /ping возвращает pong и время сервера', async (t) => {
  const app = await buildApp({ logger: false });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/ping' });

  assert.equal(response.statusCode, 200);

  const body = response.json() as { message: string; timestamp: string };
  assert.equal(body.message, 'pong');
  assert.equal(typeof body.timestamp, 'string');
  assert.ok(!Number.isNaN(Date.parse(body.timestamp)));
});
