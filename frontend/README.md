# Frontend

React + TypeScript + Vite + Mantine. Клиент API — сгенерированный из контракта OpenAPI 3.1 TypeScript SDK.

## Требования

- mise (версия Node.js задаётся в `../mise.toml`)
- собранный контракт: `../api-contract/tsp-output/openapi.yaml`

## Команды

Из корня репозитория (рекомендуется — контракт и SDK соберутся сами):

```bash
mise run dev      # контракт -> SDK -> vite dev
mise run build    # контракт -> SDK -> tsc + vite build
mise run client   # только перегенерация SDK
```

Напрямую в этой папке:

```bash
npm install            # зависимости
npm run api:generate   # SDK из ../api-contract/tsp-output/openapi.yaml
npm run dev            # dev-сервер (http://localhost:5173)
npm run build          # сборка в dist/ (сначала вызывает api:generate)
npm run preview        # предпросмотр сборки
npm run lint           # oxlint
```

## Переменные окружения

Скопируйте `.env.example` в `.env` и при необходимости измените:

- `VITE_API_BASE_URL` — адрес API. Пусто = тот же origin (в dev работает прокси).
- `BACKEND_ORIGIN` — куда Vite проксирует `/ping` в dev (по умолчанию `http://localhost:3000`).

## Структура

```text
src/
  api/
    client.ts          # настроенный клиент (baseUrl из env)
    generated/         # SDK из OpenAPI — не редактируется, в git не коммитится
  App.tsx              # UI: проверка GET /ping
  main.tsx             # MantineProvider + точка входа
openapi-ts.config.ts   # настройки генератора @hey-api/openapi-ts
```

## Контракт — единственный источник истины

Эндпоинты и типы не пишутся руками. Изменения:

1. правите `../api-contract/main.tsp`;
2. `mise run client` (или `mise run dev`) — контракт пересобирается, SDK обновляется.

Файл `src/api/generated/sdk.gen.ts` содержит типизированные функции, например:

```ts
import { healthPing } from './api/generated/sdk.gen';
import { apiClient } from './api/client';

const { data } = await healthPing({ client: apiClient, throwOnError: true });
data.message; // string — тип выведен из контракта
```
