import Fastify, { type FastifyInstance } from 'fastify';
import { config } from './config';
import { healthRoutes } from './routes/health';

export type BuildAppOptions = {
  /** Включить логи Fastify (pino). По умолчанию включены. */
  logger?: boolean;
};

/** Создаёт приложение Fastify со всеми маршрутами. */
export async function buildApp({
  logger = true,
}: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ? { level: config.logLevel } : false,
  });

  await app.register(healthRoutes);

  return app;
}
