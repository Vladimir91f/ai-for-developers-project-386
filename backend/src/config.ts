import 'dotenv/config';

/**
 * Порт из переменной окружения.
 * Пустое значение или отсутствие переменной — порт по умолчанию.
 */
function readPort(value: string | undefined): number {
  if (value === undefined || value.trim() === '') {
    return 3000;
  }

  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT value: "${value}"`);
  }

  return port;
}

/** Настройки сервера из переменных окружения (см. `.env.example`). */
export const config = {
  host: process.env.HOST ?? '0.0.0.0',
  port: readPort(process.env.PORT),
  logLevel: process.env.LOG_LEVEL ?? 'info',
  /** Каталог собранного фронтенда; в dev не задан, в контейнере — /app/public. */
  staticDir: process.env.STATIC_DIR?.trim() || undefined,
} as const;
