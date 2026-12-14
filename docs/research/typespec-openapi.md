# TypeSpec 1.x → OpenAPI 3.1: конструкции для контракта бронирования

Дата: 2026-12-14.

Вопрос тикета #7: какие конструкции TypeSpec 1.x и эмиттера `@typespec/openapi3`
нужны, чтобы описать контракт сервиса бронирования (enum'ы, ошибки 400/404/409,
общие параметры, query-параметры, ограничения строк и чисел, optional/nullable,
теги и описания), и подтверждение, что из результата генерируются SDK и
серверные типы без ручных правок.

## Краткий ответ

1. Для контракта достаточно `@typespec/http` + ядра TypeSpec; `@typespec/openapi`
   нужен только для `@operationId`, `@tagMetadata`, `@oneOf` и т. п. `@tag`,
   `@error`, `@pattern`, `@minValue`, `@maxValue`, `@summary` — встроенные
   декораторы ядра.
2. Enum описывается `enum` с явными строковыми значениями и эмитится как
   `type: string` + `enum`. Документация членов enum по умолчанию теряется; её
   сохраняет опция эмиттера `enum-strategy: annotated` (только для 3.1).
3. Optional (`?`) и nullable (`T | null`) — разные вещи: `?` убирает свойство из
   `required`, `| null` добавляет в схему вариант `null`. В OpenAPI 3.1 эмиттер
   1.18.0 выдаёт `anyOf: [T, { type: 'null' }]`; ключевого слова `nullable` в
   3.1 нет.
4. Ошибки с точными кодами 400/404/409 делаются через `@error` + `@statusCode`
   на модели и union из вариантов ответа операции. Без `@statusCode` `@error`
   даёт ответ `default`, а не конкретный код.
5. Ограничения: `@pattern` → `pattern`, `@minLength`/`@maxLength` →
   `minLength`/`maxLength`, `@minValue`/`@maxValue` → `minimum`/`maximum`,
   `@format("email")` → `format: email`. `@pattern` можно ставить на scalar и на
   свойство; якоря `^...$` поддерживаются и важны, потому что `pattern` в JSON
   Schema не анкорится неявно.
6. Общие параметры — это модели со свойствами `@path`/`@query`, которые
   разворачиваются в операцию через `...Model`. Эмиттер складывает их в
   `components.parameters` и ссылается через `$ref`; SDK разворачивает query в
   обычный объект.
7. `@tag` вешает тег на интерфейс/операцию, `@summary` даёт `summary`, doc-комментарий
   — `description`. `@operationId` фиксирует имя операции и имя функции SDK.
8. Проверено на связке TypeSpec 1.18.0 / `@typespec/openapi3` 1.18.0 /
   OpenAPI 3.1.0: результат проходит `openapi-spec-validator` 0.9.0, а
   `@hey-api/openapi-ts` 0.99.0 генерирует типы и SDK без ручных правок
   (команды и вывод — в разделе «Проверка»).

## Версии и границы применимости

- Проект закрепляет `@typespec/compiler`, `@typespec/http` и
  `@typespec/openapi3` версии `1.18.0`
  (`api-contract/package.json`).
- Официальный сайт документации сейчас показывает 1.19.0. Синтаксис из этой
  записки проверен локально компилятором 1.18.0; ссылки на docs приведены как
  первичные источники, но версия docs может быть новее.
- Эмиттер по умолчанию выпускает OpenAPI 3.0.0; 3.1 включается опцией
  `openapi-versions: ["3.1.0"]`. В проекте она уже задана в
  `api-contract/tspconfig.yaml`.
  Источник: <https://typespec.io/docs/emitters/openapi3/reference/emitter/#openapi-versions>.
- OpenAPI 3.1.0 — это JSON Schema Draft 2020-12: «Data types in the OAS are
  based on the types supported by the JSON Schema Specification Draft 2020-12»,
  а Schema Object — надмножество JSON Schema 2020-12.
  Источник: <https://spec.openapis.org/oas/v3.1.0.html#data-types>,
  <https://spec.openapis.org/oas/v3.1.0.html#schema-object>.

## Каркас контракта

```tsp
import "@typespec/http";
import "@typespec/openapi";

using Http;
using TypeSpec.OpenAPI;

@service(#{ title: "Meeting Booking API" })
namespace BookingApi;
```

- `@tag`, `@error`, `@pattern`, `@minValue`, `@maxValue`, `@summary` входят в
  стандартную библиотеку TypeSpec, отдельный import не нужен:
  <https://typespec.io/docs/standard-library/built-in-decorators/>.
- `@operationId`, `@tagMetadata`, `@oneOf`, `@useRef` живут в
  `@typespec/openapi`: <https://typespec.io/docs/libraries/openapi/reference/decorators/>.
  Если использовать `@operationId`, пакет `@typespec/openapi` нужно добавить в
  `api-contract/package.json` явно, а не полагаться на транзитивную зависимость.
  Проверено: без `import "@typespec/openapi"` и `using TypeSpec.OpenAPI`
  компилятор 1.18.0 падает с `Unknown decorator @operationId`.

## Enum

```tsp
/** Статус брони. */
enum BookingStatus {
  /** Бронь активна и занимает слот. */
  Active: "active",
  /** Бронь отменена владельцем. */
  Cancelled: "cancelled",
}
```

Получается:

```yaml
BookingStatus:
  type: string
  enum:
    - active
    - cancelled
  description: Статус брони.
```

- Синтаксис и присвоение значений: <https://typespec.io/docs/language-basics/enums/>.

- По умолчанию документация членов enum (`/** ... */` у `Active`/`Cancelled`) в
  OpenAPI не попадает. Опция `enum-strategy: annotated` эмитит `oneOf` из
  `const` с `description` у каждого варианта (только OpenAPI 3.1):
  <https://typespec.io/docs/emitters/openapi3/reference/emitter/#enum-strategy>.
  Проверено на 1.18.0:

  ```yaml
  BookingStatus:
    oneOf:
      - const: pending
        description: Booking is created but not confirmed yet.
      - const: confirmed
        description: Booking is confirmed.
  ```

  SDK в обоих случаях получает union литералов:
  `export type BookingStatus = 'active' | 'cancelled';`

- Для SDK разница не критична; annotated стоит включать, если документация
  членов enum важна для OpenAPI-читателей.

## Модели, optional и nullable

```tsp
model EventType {
  id: EventTypeId;
  title: string;
  description?: string | null;   // можно не передавать ИЛИ передать null
  durationMinutes: int32;
}

model Booking {
  id: string;
  // ...
  cancelledAt?: utcDateTime | null;
}
```

Правила:

- `description?: string` — свойство не попадает в `required`; в TypeScript/SDK
  становится `description?: string`.

- `description: string | null` — свойство обязательное, но допускает `null`.

- `description?: string | null` — можно не передавать, а если передали — можно
  `null`. Это разные состояния: «поля нет» и «поле есть со значением null».

- Optional-синтаксис: <https://typespec.io/docs/language-basics/models/#optional-properties>.

- В OpenAPI 3.1 у `string | null` нет `nullable`. Проверенный вывод 1.18.0:

  ```yaml
  cancelledAt:
    anyOf:
      - type: string
        format: date-time
      - type: 'null'
  ```

  Это соответствует JSON Schema 2020-12: `type` может быть массивом, включающим
  `"null"`: <https://datatracker.ietf.org/doc/html/draft-bhutton-json-schema-validation-01#section-6.1.1>.
  В OpenAPI 3.1 ключевого слова `nullable` нет (в 3.0.4 оно было:
  <https://spec.openapis.org/oas/v3.0.4.html#data-types>). В исходниках
  установленного эмиттера это видно в
  `api-contract/node_modules/@typespec/openapi3/dist/src/schema-emitter-3-1.js`
  (intrinsic `null` → `{ type: "null" }`) и
  `.../dist/src/openapi-helpers-3-1.js` (комментарий про
  `anyOf: [T, { type: "null" }]`).

- `?` и `| null` можно комбинировать; SDK выдаёт `?: T | null`.

- `@visibility(Lifecycle.Read)` на серверном `id` даёт `readOnly: true` и
  `readonly id` в SDK. Проверено отдельным примером. Для тела создания лучше
  отдельная модель (`CreateBookingRequest`), иначе hey-api генерирует
  дополнительный `BookingWritable`.

## Ограничения строк и чисел

| TypeSpec | OpenAPI 3.1 | Пример |
| --- | --- | --- |
| `@pattern("^[a-z0-9-]+$")` | `pattern` | slug типа события |
| `@minLength(1)` / `@maxLength(200)` | `minLength` / `maxLength` | название, slug |
| `@minValue(5)` / `@maxValue(480)` | `minimum` / `maximum` | длительность |
| `@minValueExclusive(0)` | `exclusiveMinimum` | если 0 недопустим |
| `@format("email")` | `format: email` | email гостя |
| `@minItems(1)` / `@maxItems(10)` | `minItems` / `maxItems` | массивы |

Пример scalar'а и свойства:

```tsp
@pattern("^[a-z0-9]+(-[a-z0-9]+)*$", "Ожидается slug в нижнем регистре.")
@minLength(1)
@maxLength(64)
scalar EventTypeId extends string;

model EventType {
  id: EventTypeId;

  @minLength(1)
  @maxLength(200)
  title: string;

  @minValue(5)
  @maxValue(480)
  durationMinutes: int32;
}
```

```yaml
EventTypeId:
  type: string
  minLength: 1
  maxLength: 64
  pattern: ^[a-z0-9]+(-[a-z0-9]+)*$
EventType:
  properties:
    durationMinutes:
      type: integer
      format: int32
      minimum: 5
      maximum: 480
```

Существенные детали:

- `pattern` в JSON Schema — регулярное выражение ECMA-262 и **не** анкорится
  неявно: «regular expressions are not implicitly anchored»
  (<https://datatracker.ietf.org/doc/html/draft-bhutton-json-schema-validation-01#section-6.3.3>).
  Поэтому для проверки всей строки нужны `^...$`. Проверено: компилятор
  принимает якоря и переносит их в `pattern` как есть.
- TypeSpec поддерживает упрощённый синтаксис regex: alternation, quantifiers,
  wildcard, группы; look-around, capture groups и backreferences не
  поддерживаются
  (<https://typespec.io/docs/standard-library/built-in-decorators/#@pattern>).
- Ограничения можно вешать и на scalar, и на `ModelProperty`; на свойстве они
  попадают прямо в схему свойства, на scalar — в отдельную именованную схему.
- `@format("email")` даёт `format: email`; это аннотация, а не гарантия
  runtime-валидации. Fastify/Ajv проверяет формат только при подключённых
  format-правилах.
- `plainDate` → `type: string, format: date`; `utcDateTime` →
  `type: string, format: date-time`. Проверено.

## Ошибки 400/404/409

Базовая модель:

```tsp
/** Общая форма тела ошибки. */
model ErrorBody {
  /** Машиночитаемый код ошибки. */
  code: string;
  /** Понятное человеку сообщение. */
  message: string;
}

/** Ошибка валидации входных данных. */
@error
model ValidationError extends ErrorBody {
  @statusCode statusCode: 400;
  code: "VALIDATION_ERROR";
  details?: string[];
}

/** Запрошенный объект не найден. */
@error
model NotFoundError extends ErrorBody {
  @statusCode statusCode: 404;
  code: "NOT_FOUND";
}

/** Слот уже занят. */
@error
model SlotTaken extends ErrorBody {
  @statusCode statusCode: 409;
  code: "SLOT_TAKEN";
}
```

Операция возвращает union успеха и ошибок:

```tsp
@post
@operationId("createBooking")
@route("/bookings")
create(@body body: CreateBookingRequest):
  | {
      @statusCode statusCode: 201;
      @header location: string;
      @body booking: Booking;
    }
  | ValidationError
  | SlotTaken;
```

Эмитится:

```yaml
responses:
  '201':
    description: The request has succeeded and a new resource has been created as a result.
    headers:
      location:
        required: true
        schema:
          type: string
    content:
      application/json:
        schema:
          $ref: '#/components/schemas/Booking'
  '400':
    description: Ошибка валидации входных данных.
    content:
      application/json:
        schema:
          $ref: '#/components/schemas/ValidationError'
  '409':
    description: Слот уже занят.
    content:
      application/json:
        schema:
          $ref: '#/components/schemas/SlotTaken'
```

Правила и подводные камни:

- `@error` помечает модель как ошибку, `@statusCode` задаёт HTTP-код ответа.
  Свойство со `@statusCode` не попадает в тело ответа.
  <https://typespec.io/docs/standard-library/built-in-decorators/#@error>,
  <https://typespec.io/docs/libraries/http/reference/decorators/#@TypeSpec.Http.statusCode>.

- **Для точных 400/404/409 всегда задавайте `@statusCode`.** Без него `@error`
  в проверенной связке 1.18.0 + 3.1.0 эмитит ответ `default`. Документация
  HTTP-библиотеки при этом обещает «4xx,5xx if response is marked with
  `@error`» (<https://typespec.io/docs/libraries/http/operations/#status-codes>);
  фактический вывод 1.18.0 — `default`, поэтому полагаться на неявный код
  нельзя.

- Doc-комментарий модели ошибки становится `description` соответствующего
  ответа (`400`, `404`, `409`).

- Несколько ошибок на одну операцию — это несколько вариантов union'а; каждая
  модель со своим `@statusCode` даёт отдельный ключ ответа.

- Наследование `extends` + уточнение `code` литералом сохраняет именованную
  схему и даёт дискриминатор по коду:

  ```yaml
  SlotTaken:
    type: object
    required: [code]
    properties:
      code:
        type: string
        enum: [SLOT_TAKEN]
    allOf:
      - $ref: '#/components/schemas/ErrorBody'
  ```

  SDK: `type SlotTaken = ErrorBody & { code: 'SLOT_TAKEN' }`.

- **Осторожно со spread-only моделями ошибок.** Если тело ошибки целиком
  собрано через `...ErrorBody` и у модели нет собственных свойств, эмиттер
  1.18.0 схлопывает ссылку: ответ 404 ссылается на `ErrorBody`, а не на
  `BookingNotFound` (проверено отдельным примером). С `extends` и/или
  собственным свойством/литералом `code` имя схемы сохраняется. Для #10
  рекомендуется `extends ErrorBody` + литерал `code`.

- `extends` даёт `allOf`; hey-api корректно превращает это в пересечение типов,
  а `openapi-spec-validator` считает документ валидным. Если хочется плоская
  схема без `allOf`, можно перечислить поля ошибки в каждой модели явно.

## Общие параметры и query-параметры

```tsp
/** Общий path-параметр типа события. */
model EventTypePath {
  @path eventTypeId: EventTypeId;
}

/** Общие query-параметры окна дат. */
model DateRangeQuery {
  /** Начало окна, включительно. */
  @query from?: plainDate;
  /** Конец окна, включительно. */
  @query to?: plainDate;
}

/** Query-параметры списка броней. */
model BookingListQuery {
  ...DateRangeQuery;
  @query status?: BookingStatus;
  @query @minValue(1) @maxValue(100) limit?: int32 = 50;
}

@get
@route("/event-types/{eventTypeId}/slots")
slots(...EventTypePath, ...DateRangeQuery): Slot[] | NotFoundError;

@get
@route("/bookings")
list(...BookingListQuery): Booking[];
```

Эмитится:

```yaml
parameters:
  - $ref: '#/components/parameters/EventTypePath'
  - $ref: '#/components/parameters/DateRangeQuery.from'
  - $ref: '#/components/parameters/DateRangeQuery.to'
# ...
components:
  parameters:
    BookingListQuery.limit:
      name: limit
      in: query
      required: false
      description: Размер страницы.
      schema:
        type: integer
        format: int32
        minimum: 1
        maximum: 100
        default: 50
```

- `@path`/`@query` можно ставить на свойства модели, а модель разворачивать в
  операцию через `...`
  (<https://typespec.io/docs/libraries/http/operations/#path-and-query-parameters>).
- Optional `?` → `required: false`; значение по умолчанию `= 50` → `default: 50`.
- Ограничения и `format` попадают в схему параметра.
- Эмиттер переиспользует параметры через `components.parameters`; имена вида
  `Model.prop` — внутренние. SDK (hey-api 0.99.0) разворачивает их обратно в
  inline-объект query и дополнительно экспортирует алиасы
  (`DateRangeQueryFrom`, `BookingListQueryLimit` и т. п.). Это не ошибка, но
  лишние публичные имена.
- `@query` на массивах требует осознанного `explode`/`format`; для MVP броней
  не нужно. Детали:
  <https://typespec.io/docs/libraries/http/reference/decorators/#@TypeSpec.Http.query>.

## Теги, описания, operationId

```tsp
@tag("Bookings")
@doc("Создание и просмотр броней.")
interface Bookings {
  /** Список броней по всем типам событий. */
  @summary("Список броней")
  @get
  @route("/bookings")
  list(...BookingListQuery): Booking[];
}
```

- `@tag` можно вешать на namespace, interface или operation; несколько тегов —
  несколько декораторов. В корне документа появляется `tags: [{ name: ... }]`.
  <https://typespec.io/docs/standard-library/built-in-decorators/#@tag>.
- `@summary` → `summary`, doc-комментарий или `@doc` → `description`.
  Проверено: `summary` и `description` эмитятся одновременно.
- `@operationId("createBooking")` фиксирует `operationId`; без него стратегия
  по умолчанию `parent-container` даёт `Bookings_list`, `EventTypes_slots`.
  Имя интерфейса может измениться — вместе с ним изменится имя функции SDK.
  Для стабильного API задавайте `@operationId` явно.
  <https://typespec.io/docs/emitters/openapi3/reference/emitter/#operation-id-strategy>.
- **Подводный камень doc-комментариев:** символ `@` в тексте комментария
  воспринимается как TSDoc-тег и обрезает описание. Проверено на 1.18.0:
  `/** Only @error, no status code. */` даёт `description: Only`,
  `/** Email a@b.com */` — `description: Email a`. Если нужно упомянуть
  декоратор или email в описании, берите `@` в обратные кавычки:
  ``/** Требует `@error` и статус. */``.
- `info.version` в проверенном выводе — `0.0.0`. В 1.18 `@service` принимает
  только `title` (`ServiceOptions` в
  `api-contract/node_modules/@typespec/compiler/lib/std/decorators.tsp`), поэтому
  версия контракта задаётся отдельно (например, через `@typespec/versioning`)
  или остаётся `0.0.0`; для MVP это не блокер.

## Полный пример контракта

Файл ниже компилируется на 1.18.0 и проходит валидацию OpenAPI 3.1.0. Это не
готовая финальная спецификация #10, а проверенный каркас со всеми нужными
конструкциями.

```tsp
import "@typespec/http";
import "@typespec/openapi";

using Http;
using TypeSpec.OpenAPI;

@service(#{ title: "Meeting Booking API" })
namespace BookingApi;

/** Статус брони. */
enum BookingStatus {
  /** Бронь активна и занимает слот. */
  Active: "active",
  /** Бронь отменена владельцем. */
  Cancelled: "cancelled",
}

/** Общая форма тела ошибки. */
model ErrorBody {
  /** Машиночитаемый код ошибки. */
  code: string;

  /** Понятное человеку сообщение. */
  message: string;
}

/** Ошибка валидации входных данных. */
@error
model ValidationError extends ErrorBody {
  @statusCode statusCode: 400;
  code: "VALIDATION_ERROR";
  /** Список проблем по полям. */
  details?: string[];
}

/** Запрошенный объект не найден. */
@error
model NotFoundError extends ErrorBody {
  @statusCode statusCode: 404;
  code: "NOT_FOUND";
}

/** Слот уже занят другой активной бронью. */
@error
model SlotTaken extends ErrorBody {
  @statusCode statusCode: 409;
  code: "SLOT_TAKEN";
}

/** Slug типа события: строчные латинские буквы, цифры и дефисы. */
@pattern("^[a-z0-9]+(-[a-z0-9]+)*$", "Ожидается slug в нижнем регистре.")
@minLength(1)
@maxLength(64)
scalar EventTypeId extends string;

/** Тип события, который настраивает владелец. */
model EventType {
  /** Slug, задаваемый владельцем. */
  id: EventTypeId;

  /** Название типа события. */
  @minLength(1)
  @maxLength(200)
  title: string;

  /** Необязательное описание; null означает «без описания». */
  description?: string | null;

  /** Длительность в минутах. */
  @minValue(5)
  @maxValue(480)
  durationMinutes: int32;
}

/** Свободный слот записи. */
model Slot {
  start: utcDateTime;
  end: utcDateTime;
  available: boolean;
}

/** Бронь. */
model Booking {
  id: string;
  eventTypeId: EventTypeId;

  /** Снимок названия типа события на момент брони. */
  eventTypeTitle: string;

  /** Снимок длительности на момент брони. */
  durationMinutes: int32;

  start: utcDateTime;
  end: utcDateTime;
  guestName: string;

  @format("email")
  guestEmail: string;

  status: BookingStatus;

  /** Момент отмены; null, пока бронь активна. */
  cancelledAt?: utcDateTime | null;
}

/** Тело запроса на создание брони. */
model CreateBookingRequest {
  eventTypeId: EventTypeId;
  start: utcDateTime;
  guestName: string;

  @format("email")
  guestEmail: string;
}

/** Общий path-параметр типа события. */
model EventTypePath {
  @path eventTypeId: EventTypeId;
}

/** Общий path-параметр брони. */
model BookingPath {
  @path bookingId: string;
}

/** Общие query-параметры окна дат. */
model DateRangeQuery {
  /** Начало окна, включительно. */
  @query from?: plainDate;

  /** Конец окна, включительно. */
  @query to?: plainDate;
}

/** Query-параметры списка броней. */
model BookingListQuery {
  ...DateRangeQuery;

  /** Фильтр по статусу. */
  @query status?: BookingStatus;

  /** Размер страницы. */
  @query @minValue(1) @maxValue(100) limit?: int32 = 50;
}

@tag("Event types")
@doc("Типы событий и их слоты.")
interface EventTypes {
  /** Список типов событий. */
  @get
  @route("/event-types")
  list(): EventType[];

  /** Свободные слоты типа события в окне дат. */
  @get
  @route("/event-types/{eventTypeId}/slots")
  slots(...EventTypePath, ...DateRangeQuery): Slot[] | NotFoundError;
}

@tag("Bookings")
@doc("Создание и просмотр броней.")
interface Bookings {
  /** Список броней по всем типам событий. */
  @get
  @route("/bookings")
  list(...BookingListQuery): Booking[];

  /** Создать бронь на выбранный слот. */
  @post
  @operationId("createBooking")
  @route("/bookings")
  create(@body body: CreateBookingRequest):
    | {
        @statusCode statusCode: 201;
        @header location: string;
        @body booking: Booking;
      }
    | ValidationError
    | SlotTaken;

  /** Отменить бронь. Доступно только владельцу. */
  @post
  @route("/bookings/{bookingId}/cancel")
  cancel(...BookingPath): Booking | NotFoundError | ValidationError;
}
```

## Проверка: валидность и генерация без ручных правок

Команды (Windows, из корня репозитория; путь worktree подставлен для примера).
Перед запуском сохраните пример выше в `api-contract/scratch/booking.tsp`.

```powershell
# 1. Компиляция контракта
cd api-contract
npx tsp compile scratch/booking.tsp --output-dir scratch/booking-out

# 2. Валидация OpenAPI 3.1
python -m venv C:\Users\vladi\AppData\Local\Temp\opencode\oasvenv
C:\Users\vladi\AppData\Local\Temp\opencode\oasvenv\Scripts\python.exe -m pip install openapi-spec-validator
@'
from openapi_spec_validator import validate
from openapi_spec_validator.readers import read_from_filename

doc = read_from_filename(r"scratch/booking-out/openapi.yaml")[0]
validate(doc)
print("VALID", doc["openapi"])
'@ | Set-Content scratch/validate-openapi.py
C:\Users\vladi\AppData\Local\Temp\opencode\oasvenv\Scripts\python.exe scratch/validate-openapi.py

# 3. Серверные типы и JSON-схемы (конфиг backend)
cd ../backend
.\node_modules\.bin\openapi-ts.cmd -i ..\api-contract\scratch\booking-out\openapi.yaml `
  -o ..\api-contract\scratch\booking-gen-backend -p @hey-api/typescript @hey-api/schemas

# 4. SDK и типы (конфиг frontend)
cd ../frontend
.\node_modules\.bin\openapi-ts.cmd -i ..\api-contract\scratch\booking-out\openapi.yaml `
  -o ..\api-contract\scratch\booking-gen-frontend
```

Результаты:

- `openapi-spec-validator` 0.9.0: `VALID 3.1.0`.
- `@redocly/cli` также разобрал документ и сообщил только о style-правилах
  (`operation-summary`, `security-defined`, `no-empty-servers`), а не об
  ошибках спецификации.
- `@hey-api/openapi-ts` 0.99.0 (тот же, что в проекте): backend-конфиг — 3
  файла (`types.gen.ts`, `schemas.gen.ts`, `index.ts`); frontend-конфиг — 4
  файла + каталоги `client/` и `core/`. Ошибок генерации нет.
- `tsc --noEmit --strict` по сгенерированным backend `types.gen.ts` и
  `schemas.gen.ts` проходит без ошибок.

Что получилось в сгенерированных типах:

```ts
// frontend/backend types.gen.ts
export type BookingStatus = 'active' | 'cancelled';

export type Booking = {
  id: string;
  eventTypeId: EventTypeId;
  // ...
  cancelledAt?: string | null;
};

export type CreateBookingErrors = {
  400: ValidationError;
  409: SlotTaken;
};

export type ValidationError = ErrorBody & {
  code: 'VALIDATION_ERROR';
  details?: Array<string>;
};

export type CreateBookingResponses = {
  201: Booking;
};
```

```ts
// sdk.gen.ts
export const createBooking = <ThrowOnError extends boolean = false>(
  options: Options<CreateBookingData, ThrowOnError>,
): RequestResult<CreateBookingResponses, CreateBookingErrors, ThrowOnError> =>
  (options.client ?? client).post<CreateBookingResponses, CreateBookingErrors, ThrowOnError>({
    url: '/bookings',
    // ...
  });
```

То есть:

- enum → union строковых литералов;
- `?` → `?:`, `| null` → `| null`;
- ошибки сгруппированы по HTTP-коду (`400`, `409`), есть общий union
  `CreateBookingError`;
- `@operationId("createBooking")` дал функцию `createBooking`;
- литерал `code` в модели ошибки стал литеральным типом, пригодным для
  discriminated union на клиенте;
- ручные правки сгенерированных файлов не понадобились.

## Риски и рекомендации для #10

1. **Добавить `@typespec/openapi` в `api-contract/package.json`**, если
   использовать `@operationId`. Сейчас пакет есть только транзитивно, а
   `using TypeSpec.OpenAPI` без явного импорта не работает.
2. **Каждой ошибке — свой `@statusCode`.** Иначе получите `default` и потеряете
   типизацию по коду в SDK.
3. **Модели ошибок делать через `extends ErrorBody` + литерал `code`**, а не
   через spread-only. Иначе эмиттер может схлопнуть схему до `ErrorBody`
   (проверено) и SDK потеряет различимость ошибок.
4. **Зафиксировать `@operationId` для всех публичных операций.** Имена SDK
   выводятся из `operationId`; переименование интерфейса иначе станет
   breaking change. `mise run check` сравнивает контракт с `origin/main`, так
   что это важно.
5. **Явно решить, где `?`, а где `| null`.** Для PATCH/частичных обновлений
   разница между «не передали» и «передали null» — часть контракта.
6. **Для `pattern` использовать якоря `^...$`**, если нужна проверка всей
   строки: JSON Schema не анкорит regex автоматически.
7. **Не упоминать `@decorator` и email в doc-комментариях без backticks** —
   описание обрежется на `@`.
8. **Проверить Fastify-обвязку.** `schemas.gen.ts` сохраняет
   `$ref: '#/components/schemas/...'`. Для валидации в Fastify эти ссылки нужно
   разрешать/регистрировать (например, добавить все схемы в Ajv с
   соответствующими `$id` или использовать плагин/резолвер). Сами
   сгенерированные файлы править не нужно — это задача интеграции, а не
   контракта.
9. **`readOnly`/`@visibility` может породить `BookingWritable`.** Если имена
   типов важны, лучше отдельные модели запроса (`CreateBookingRequest`) и
   ответа (`Booking`), как в примере.

## Источники

Официальная документация TypeSpec:

- Модели и optional-свойства:
  <https://typespec.io/docs/language-basics/models/#optional-properties>
- Enum и значения:
  <https://typespec.io/docs/language-basics/enums/>
- Встроенные декораторы (`@error`, `@pattern`, `@minValue`, `@maxValue`,
  `@minLength`, `@maxLength`, `@format`, `@summary`, `@tag`, `@doc`):
  <https://typespec.io/docs/standard-library/built-in-decorators/>
- HTTP-декораторы (`@path`, `@query`, `@statusCode`, `@body`, `@header`):
  <https://typespec.io/docs/libraries/http/reference/decorators/>
- HTTP-операции, статусы, implicit body, автоматическая видимость:
  <https://typespec.io/docs/libraries/http/operations/>
- OpenAPI-декораторы (`@operationId`, `@tagMetadata`, `@oneOf`):
  <https://typespec.io/docs/libraries/openapi/reference/decorators/>
- Опции эмиттера (`openapi-versions`, `enum-strategy`,
  `operation-id-strategy`):
  <https://typespec.io/docs/emitters/openapi3/reference/emitter/>

Спецификации:

- OpenAPI 3.1.0, Data Types:
  <https://spec.openapis.org/oas/v3.1.0.html#data-types>
- OpenAPI 3.1.0, Schema Object:
  <https://spec.openapis.org/oas/v3.1.0.html#schema-object>
- OpenAPI 3.0.4, `nullable`:
  <https://spec.openapis.org/oas/v3.0.4.html#data-types>
- JSON Schema Validation 2020-12, `type` (массив типов, включая `null`):
  <https://datatracker.ietf.org/doc/html/draft-bhutton-json-schema-validation-01#section-6.1.1>
- JSON Schema Validation 2020-12, `pattern` (ECMA-262, без неявных якорей):
  <https://datatracker.ietf.org/doc/html/draft-bhutton-json-schema-validation-01#section-6.3.3>
- JSON Schema Validation 2020-12, `minimum`/`maximum`/`exclusiveMinimum`:
  <https://datatracker.ietf.org/doc/html/draft-bhutton-json-schema-validation-01#section-6.2>

Локальные первоисточники (после `npm install` в `api-contract`):

- `api-contract/node_modules/@typespec/openapi3/dist/src/schema-emitter-3-1.js` —
  эмиссия `null` и union'ов в 3.1.
- `api-contract/node_modules/@typespec/openapi3/dist/src/openapi-helpers-3-1.js` —
  комментарий про `anyOf: [T, { type: "null" }]`.
- `api-contract/node_modules/@typespec/openapi3/dist/src/lib.js` — опции
  `openapi-versions`, `enum-strategy`, `operation-id-strategy`.
- `frontend/node_modules/@hey-api/openapi-ts/package.json` — версия генератора
  `0.99.0`.
