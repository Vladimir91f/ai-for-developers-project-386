import Fastify, { type FastifyInstance } from 'fastify';
import { config } from './config';
import { registerErrorHandler } from './errors';
import { adminEventTypesRoutes } from './routes/admin-event-types';
import { adminScheduleRoutes } from './routes/admin-schedule';
import { eventTypesRoutes } from './routes/event-types';
import { healthRoutes } from './routes/health';
import type { Booking } from './store/app-store';
import { createAppStore } from './store/app-store';

export type BuildAppOptions = {
  /** Включить логи Fastify (pino). По умолчанию включены. */
  logger?: boolean;
  /** Часы приложения; тесты фиксируют «сегодня» и текущий момент. */
  now?: () => Date;
  /** Начальные записи: шов для проверки занятости до появления операций записи. */
  bookings?: readonly Booking[];
};

/** Создаёт приложение Fastify со всеми маршрутами и собственным хранилищем. */
export async function buildApp({
  logger = true,
  now,
  bookings,
}: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ? { level: config.logLevel } : false,
  });

  const store = createAppStore({ now, bookings });
  registerErrorHandler(app);

  await app.register(healthRoutes);
  await app.register(eventTypesRoutes(store));
  await app.register(adminEventTypesRoutes(store));
  await app.register(adminScheduleRoutes(store));

  return app;
}
