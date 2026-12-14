# API Contract

Единый источник истины для API: TypeSpec → OpenAPI 3.1 → кодогенерация клиента (фронтенд) и типов/схем (бэкенд).

## Требования

- mise (<https://mise.jdx.dev>) — версия Node.js задаётся в `../mise.toml`.

## Команды

```bash
mise install              # поставить Node.js из mise.toml (однократно)
mise run contract         # из корня репозитория: собрать контракт
```

Или напрямую в этой папке (Node 24 подхватывается через mise):

```bash
npm install        # зависимости
npm run compile    # tsp compile . -> tsp-output/openapi.yaml
npm run watch      # пересборка при изменении
```

## Структура

- `main.tsp` — описание сервиса и эндпоинтов.
- `tspconfig.yaml` — эмиттер OpenAPI 3.1, выход в `tsp-output/`.
- `tsp-output/openapi.yaml` — сгенерированный контракт (в git не коммитится, генерируется сборкой).

## Эндпоинты

### Публичные

| Метод | Путь                                      | Успех | Назначение                       |
|-------|-------------------------------------------|-------|----------------------------------|
| GET   | `/ping`                                   | 200   | Проверка доступности API         |
| GET   | `/event-types`                            | 200   | Список типов встреч              |
| GET   | `/event-types/{eventTypeId}/availability` | 200   | Свободные слоты на 14 дней       |
| POST  | `/bookings`                               | 201   | Создать запись на свободный слот |

`availability` возвращает `{ timezone, days }`, где `days` — 14 дней с массивами
`slots` (время в UTC). Ошибки публичных операций: `400 VALIDATION_ERROR`,
`400 INVALID_JSON`, `404 NOT_FOUND`, `409 SLOT_TAKEN`.

### Админские (без аутентификации)

| Метод  | Путь                                 | Успех | Назначение                         |
|--------|--------------------------------------|-------|------------------------------------|
| GET    | `/admin/event-types`                 | 200   | Список типов встреч для владельца  |
| POST   | `/admin/event-types`                 | 201   | Создать тип встречи                |
| PATCH  | `/admin/event-types/{id}`            | 200   | Изменить тип встречи               |
| DELETE | `/admin/event-types/{id}`            | 204   | Удалить тип встречи                |
| GET    | `/admin/schedule`                    | 200   | Часовой пояс и интервалы           |
| PUT    | `/admin/schedule`                    | 200   | Заменить рабочее время целиком     |
| GET    | `/admin/bookings`                    | 200   | Предстоящие активные записи        |
| POST   | `/admin/bookings/{bookingId}/cancel` | 200   | Отменить запись                    |

`GET /admin/bookings` возвращает `{ timezone, bookings }` — активные записи со
стартом в будущем, отсортированные по началу. Список типов встреч в админке
читается через `GET /admin/event-types`; публичный `GET /event-types` остаётся
для гостя. Ошибки админских операций: `400 VALIDATION_ERROR`,
`400 INVALID_JSON`, `404 NOT_FOUND`, `409 EVENT_TYPE_ID_TAKEN`,
`409 BOOKING_ALREADY_CANCELLED`, `500 INTERNAL_ERROR`.

Единое тело ошибки — `{ code, message, details? }`; `details` содержит
`{ field, message }` и приходит только с `VALIDATION_ERROR`. Битый JSON даёт
`400 INVALID_JSON`, неизвестный маршрут — `404 NOT_FOUND`, непредвиденное
исключение — `500 INTERNAL_ERROR` без текста исключения.
