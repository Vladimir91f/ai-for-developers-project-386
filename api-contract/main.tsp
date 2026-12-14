import "@typespec/http";

using Http;

/** API календаря встреч: проверка доступности сервиса и работа с бронированиями. */
@service(#{ title: "Календарь звонков API" })
namespace ApiContract;

/** Ответ эндпоинта проверки доступности. */
model PingResponse {
  /** Всегда "pong". */
  message: string;

  /** Время ответа сервера в формате ISO 8601. */
  timestamp: utcDateTime;
}

@tag("Health")
interface Health {
  /** Проверка доступности API. Возвращает pong, если сервис работает. */
  @route("/ping")
  @get
  ping(): PingResponse;
}

/** Тип встречи, который предлагает владелец календаря. */
model EventType {
  /** Человекочитаемый идентификатор: строчные латинские буквы, цифры и дефисы. */
  @pattern("^[a-z0-9]+(-[a-z0-9]+)*$", "Ожидается slug в нижнем регистре.")
  @minLength(1)
  @maxLength(64)
  id: string;

  /** Название типа встречи. */
  @minLength(1)
  @maxLength(100)
  title: string;

  /** Описание для гостя: что будет на встрече. */
  @minLength(1)
  @maxLength(1000)
  description: string;

  /** Длительность встречи в минутах: 5–480, кратно 5. */
  @minValue(5)
  @maxValue(480)
  durationMinutes: int32;
}

@tag("Event types")
interface EventTypes {
  /** Список типов встреч, опубликованных владельцем. */
  @route("/event-types")
  @get
  list(): EventType[];
}

/** Общая форма тела ошибки API. */
model ErrorBody {
  /** Машиночитаемый код ошибки. */
  code: string;

  /** Понятное человеку сообщение. */
  message: string;
}

/** Тип встречи с таким идентификатором уже существует. */
@error
model EventTypeIdTaken extends ErrorBody {
  @statusCode statusCode: 409;
  code: "EVENT_TYPE_ID_TAKEN";
}

/** Одна проблема валидации входных данных. */
model FieldViolation {
  /** Поле запроса, к которому относится проблема. */
  field: string;

  /** Понятное человеку объяснение. */
  message: string;
}

/** Входные данные не прошли валидацию. */
@error
model ValidationError extends ErrorBody {
  @statusCode statusCode: 400;
  code: "VALIDATION_ERROR";

  /** Список проблем по полям. */
  details?: FieldViolation[];
}

@tag("Admin")
interface AdminEventTypes {
  /** Создать тип встречи. */
  @route("/admin/event-types")
  @post
  create(@body body: EventType):
    | {
        @statusCode statusCode: 201;
        @body body: EventType;
      }
    | ValidationError
    | EventTypeIdTaken;
}
