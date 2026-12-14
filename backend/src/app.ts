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
};

/** Создаёт приложение Fastify со всеми маршрутами и собственным хранилищем. */
export async function buildApp({
  logger = true,
  now,
  preHandler,
}: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ? { level: config.logLevel } : false,
  });

  const store = createAppStore({ now });
  registerErrorHandler(app);

  if (preHandler) {
    app.addHook('preHandler', preHandler);
  }

  await app.register(healthRoutes);
  await app.register(eventTypesRoutes(store));
  await app.register(adminEventTypesRoutes(store));
  await app.register(adminScheduleRoutes(store));
  await app.register(bookingsRoutes(store));
  await app.register(adminBookingsRoutes(store));

  return app;
}
