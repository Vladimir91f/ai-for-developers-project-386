import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildApp } from '../src/app';

async function createStaticDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'booking-static-'));
  await mkdir(join(dir, 'assets'), { recursive: true });
  await writeFile(join(dir, 'index.html'), '<!doctype html><div id="root">SPA</div>');
  await writeFile(join(dir, 'assets', 'app.js'), 'console.log("app");');
  return dir;
}

test('раздаёт собранный фронтенд и SPA-маршруты, не перехватывая API', async (t) => {
  const staticDir = await createStaticDir();
  const app = await buildApp({ logger: false, staticDir });
  t.after(async () => {
    await app.close();
    await rm(staticDir, { recursive: true, force: true });
  });

  const page = await app.inject({
    method: 'GET',
    url: '/admin/event-types',
    headers: { accept: 'text/html' },
  });
  assert.equal(page.statusCode, 200);
  assert.match(page.headers['content-type'] ?? '', /^text\/html/);
  assert.match(page.body, /<div id="root">SPA<\/div>/);

  const nestedPage = await app.inject({
    method: 'GET',
    url: '/book/intro-call',
    headers: { accept: 'text/html' },
  });
  assert.equal(nestedPage.statusCode, 200);
  assert.match(nestedPage.body, /SPA/);

  const api = await app.inject({
    method: 'GET',
    url: '/admin/event-types',
    headers: { accept: 'application/json' },
  });
  assert.equal(api.statusCode, 200);
  assert.deepEqual(api.json(), []);

  const asset = await app.inject({ method: 'GET', url: '/assets/app.js' });
  assert.equal(asset.statusCode, 200);
  assert.match(asset.body, /console\.log/);
});

test('STATIC_DIR без index.html даёт понятную ошибку', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'booking-static-empty-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  await assert.rejects(() => buildApp({ logger: false, staticDir: dir }), /index\.html/);
});
