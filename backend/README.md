# Backend

Node.js + TypeScript + Fastify. Типы и JSON Schema для валидации/сериализации
генерируются из контракта OpenAPI 3.1. Эндпоинты реализуют контракт, описанный в
`../api-contract/main.tsp`.

## Требования

- mise (версия Node.js задаётся в `../mise.toml`)
- собранный контракт: `../api-contract/tsp-output/openapi.yaml`

## Команды

Из корня репозитория (рекомендуется — контракт соберётся сам):

```bash
mise run backend        # контракт -> типы/схемы -> tsx watch (http://localhost:3000)
mise run backend-build  # контракт -> типы/схемы -> tsc -> dist/
mise run test           # контракт -> типы/схемы -> тесты
```

Напрямую в этой папке:

```bash
npm install            # зависимости
npm run generate       # типы и JSON Schema из ../api-contract/tsp-output/openapi.yaml
npm run dev            # dev-сервер с watch и предварительной генерацией
npm run serve          # dev-сервер с watch без генерации (контракт уже собран)
npm run build          # сборка в dist/ (сначала вызывает generate)
npm start              # запуск собранного dist/server.js
npm run typecheck      # проверка типов без сборки
npm test               # тесты через node:test + tsx
```

## Переменные окружения

Скопируйте `.env.example` в `.env` и при необходимости измените:

- `HOST` — адрес, который слушает Fastify (по умолчанию `0.0.0.0`);
- `PORT` — порт (по умолчанию `3000`; его же ждёт Vite-прокси фронтенда);
- `LOG_LEVEL` — уровень логов pino (по умолчанию `info`).

## Структура

```text
src/
  api/generated/         # типы и JSON Schema из OpenAPI — не редактируется, в git не коммитится
  availability/slots.ts  # окно 14 дней и сетка свободных слотов
  booking-overlap.ts     # единый предикат занятости полуинтервала для слотов и записи
  booking-schema.ts      # JSON-схема Booking для сериализации Fastify
  errors.ts              # схемы ошибок и обработчик единого тела ошибки
  store/                 # состояние в памяти: профиль, рабочее время, записи
    app-store.ts         # создание хранилища и сид рабочего времени
    bookings.ts          # создание, список предстоящих и отмена записей
  routes/                # HTTP-маршруты: health, публичные и админские
  app.ts                 # сборка приложения Fastify (buildApp)
  config.ts              # переменные окружения
  server.ts              # listen + graceful shutdown
test/                    # HTTP-тесты через app.inject (node:test + tsx)
openapi-ts.config.ts     # настройки генератора @hey-api/openapi-ts
```

## Контракт — единственный источник истины

Маршруты и схемы не пишутся руками. Изменения:

1. правите `../api-contract/main.tsp`;
2. `mise run backend` (или `mise run backend-build`) — контракт пересобирается,
   типы и JSON Schema обновляются.

Сгенерированные файлы:

- `src/api/generated/types.gen.ts` — TypeScript-типы моделей и операций;
- `src/api/generated/schemas.gen.ts` — JSON Schema для `schema.response`/`schema.body` Fastify.

Пример использования в маршруте:

```ts
import { PingResponseSchema } from '../api/generated/schemas.gen';
import type { PingResponse } from '../api/generated/types.gen';

app.get(
  '/ping',
  {
    schema: {
      response: { 200: PingResponseSchema },
    },
  },
  async (): Promise<PingResponse> => ({
    message: 'pong',
    timestamp: new Date().toISOString(),
  }),
);
```

## Эндпоинты

Полная таблица с кодами ответов — `../api-contract/README.md`. Бэкенд реализует
все операции контракта: `/ping`, публичные `/event-types` и `/bookings`, а также
админские `/admin/event-types`, `/admin/schedule` и `/admin/bookings`.
