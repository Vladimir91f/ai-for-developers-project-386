import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { config } from './config';
import { registerErrorHandler } from './errors';
import { adminBookingsRoutes } from './routes/admin-bookings';
import { adminEventTypesRoutes } from './routes/admin-event-types';
import { adminScheduleRoutes } from './routes/admin-schedule';
import { bookingsRoutes } from './routes/bookings';
import { eventTypesRoutes } from './routes/event-types';
import { healthRoutes } from './routes/health';
import { createAppStore } from './store/app-store';

/** Хук до обработчика: тестовый шов для барьера конкурентности. */
type AppPreHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<void> | void;
export type BuildAppOptions = {
  /** Включить логи Fastify (pino). По умолчанию включены. */
  logger?: boolean;
  /** Часы приложения; тесты фиксируют «сегодня» и текущий момент. */
  now?: () => Date;
  /** Тестовый шов: общий `preHandler`, например барьер одновременного старта. */
  preHandler?: AppPreHandler;
  /** Каталог собранного фронтенда; по умолчанию берётся из STATIC_DIR. */
  staticDir?: string;
};

/** Создаёт приложение Fastify со всеми маршрутами и собственным хранилищем. */
export async function buildApp({
  logger = true,
  now,
  preHandler,
  staticDir = config.staticDir,
}: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ? { level: config.logLevel } : false,
  });

  const store = createAppStore({ now });
  registerErrorHandler(app);

  if (preHandler) {
    app.addHook('preHandler', preHandler);
  }

  if (staticDir) {
    const indexFile = join(staticDir, 'index.html');
    if (!existsSync(indexFile)) {
      throw new Error(`STATIC_DIR не содержит index.html: ${staticDir}`);
    }
    const indexHtml = await readFile(indexFile, 'utf8');

    // Навигация браузера по /book и /admin/* должна открыть SPA, а не API.
    // SDK шлёт Accept без text/html, поэтому его запросы идут в маршруты API.
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return;
      }

      const accept = request.headers.accept ?? '';
      if (!accept.includes('text/html')) {
        return;
      }

      const path = request.url.split('?')[0] ?? '/';
      if (path.startsWith('/assets/') || path === '/favicon.svg') {
        return;
      }

      return reply.type('text/html; charset=utf-8').send(indexHtml);
    });

    await app.register(fastifyStatic, { root: staticDir });
  }

  await app.register(healthRoutes);
  await app.register(eventTypesRoutes(store));
  await app.register(adminEventTypesRoutes(store));
  await app.register(adminScheduleRoutes(store));
  await app.register(bookingsRoutes(store));
  await app.register(adminBookingsRoutes(store));

  return app;
}
