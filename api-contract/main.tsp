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

/**
 * Новые значения типа встречи; идентификатор задаётся путём и не меняется.
 *
 * Поля валидируются так же, как при создании. Дубликат идентификатора при
 * изменении невозможен: `id` не входит в тело запроса.
 */
model UpdateEventTypeRequest {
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

/** Рабочий интервал владельца в конкретный день недели. */
model WorkingInterval {
  /** День недели: 1 — понедельник, 7 — воскресенье. */
  @minValue(1)
  @maxValue(7)
  weekday: int32;

  /** Начало интервала в формате `HH:mm` в часовом поясе владельца. */
  @pattern("^([01][0-9]|2[0-3]):[0-5][0-9]$", "Ожидается время в формате HH:mm.")
  startTime: string;

  /** Конец интервала в формате `HH:mm` в часовом поясе владельца. */
  @pattern("^([01][0-9]|2[0-3]):[0-5][0-9]$", "Ожидается время в формате HH:mm.")
  endTime: string;
}

/** Недельное рабочее время владельца: часовой пояс и интервалы по дням. */
model Schedule {
  /** Часовой пояс владельца, в котором заданы интервалы. */
  timezone: string;

  /** Рабочие интервалы; пустой список запрещён. */
  @minItems(1)
  intervals: WorkingInterval[];
}

/** Новое недельное рабочее время; заменяет текущее целиком. */
model ReplaceScheduleRequest {
  /** Новый набор интервалов; пустой список запрещён. */
  @minItems(1)
  intervals: WorkingInterval[];
}

/** Свободный слот записи в часовом поясе владельца. */
model AvailabilitySlot {
  /** Момент начала слота в UTC. */
  startsAt: utcDateTime;

  /** Момент окончания слота в UTC: начало плюс длительность типа встречи. */
  endsAt: utcDateTime;
}

/** Один день окна записи с его свободными слотами. */
model AvailabilityDay {
  /** Календарная дата в часовом поясе владельца. */
  date: plainDate;

  /** Свободные слоты дня; пустой список означает, что записаться нельзя. */
  slots: AvailabilitySlot[];
}

/** Доступность типа встречи на 14 календарных дней. */
model Availability {
  /** Часовой пояс владельца, в котором заданы даты и время. */
  timezone: string;

  /** Дни окна записи, начиная с сегодняшнего дня в часовом поясе владельца. */
  days: AvailabilityDay[];
}

/** Статус записи: активная запись занимает время, отменённая — нет. */
enum BookingStatus {
  /** Запись занимает слот. */
  Active: "active",

  /** Запись отменена владельцем и слот свободен. */
  Cancelled: "cancelled",
}

/** Запись гостя на слот типа встречи. */
model Booking {
  /** Идентификатор записи. */
  id: string;

  /** Идентификатор типа встречи на момент записи. */
  eventTypeId: string;

  /** Снимок названия типа встречи на момент записи. */
  eventTypeTitle: string;

  /** Снимок длительности типа встречи на момент записи. */
  durationMinutes: int32;

  /** Момент начала записи в UTC. */
  startsAt: utcDateTime;

  /** Момент окончания записи в UTC: начало плюс длительность. */
  endsAt: utcDateTime;

  /** Имя гостя. */
  @minLength(1)
  @maxLength(100)
  guestName: string;

  /** Email гостя для связи. */
  @format("email")
  @maxLength(254)
  guestEmail: string;

  /** Статус записи. */
  status: BookingStatus;

  /** Момент создания записи в UTC. */
  createdAt: utcDateTime;
}

/** Тело запроса на создание записи. */
model CreateBookingRequest {
  /** Идентификатор типа встречи, на который записывается гость. */
  eventTypeId: string;

  /** Начало выбранного свободного слота в UTC. */
  startsAt: utcDateTime;

  /** Имя гостя. */
  @minLength(1)
  @maxLength(100)
  guestName: string;

  /** Email гостя для связи. */
  @format("email")
  @maxLength(254)
  guestEmail: string;
}

/** Предстоящие записи владельца в его часовом поясе. */
model BookingList {
  /** Часовой пояс владельца, в котором владелец видит время записей. */
  timezone: string;

  /** Активные записи со стартом в будущем; порядок — по возрастанию начала. */
  bookings: Booking[];
}

/** Path-параметр типа встречи. */
model EventTypePath {
  @path eventTypeId: string;
}

/** Path-параметр записи. */
model BookingPath {
  @path bookingId: string;
}

@tag("Event types")
interface EventTypes {
  /** Список типов встреч, опубликованных владельцем. */
  @route("/event-types")
  @get
  list(): EventType[];

  /** Свободные слоты типа встречи на ближайшие 14 календарных дней. */
  @route("/event-types/{eventTypeId}/availability")
  @get
  availability(...EventTypePath): Availability | NotFoundError;
}

@tag("Bookings")
interface Bookings {
  /** Создать запись на выбранный свободный слот. */
  @route("/bookings")
  @post
  create(@body body: CreateBookingRequest):
    | {
        @statusCode statusCode: 201;
        @body body: Booking;
      }
    | ValidationError
    | NotFoundError
    | SlotTaken;
}

/** Общая форма тела ошибки API. */
model ErrorBody {
  /** Машиночитаемый код ошибки. */
  code: string;

  /** Понятное человеку сообщение. */
  message: string;
}

/** Запрошенный объект не найден. */
@error
model NotFoundError extends ErrorBody {
  @statusCode statusCode: 404;
  code: "NOT_FOUND";
}

/** Тип встречи с таким идентификатором уже существует. */
@error
model EventTypeIdTaken extends ErrorBody {
  @statusCode statusCode: 409;
  code: "EVENT_TYPE_ID_TAKEN";
}

/** Запись уже отменена раньше: повторная отмена не меняет состояние. */
@error
model BookingAlreadyCancelled extends ErrorBody {
  @statusCode statusCode: 409;
  code: "BOOKING_ALREADY_CANCELLED";
}

/** Выбранный слот пересекается с активной записью. */
@error
model SlotTaken extends ErrorBody {
  @statusCode statusCode: 409;
  code: "SLOT_TAKEN";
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

/** Тело запроса не удалось разобрать как JSON. */
@error
model InvalidJsonError extends ErrorBody {
  @statusCode statusCode: 400;
  code: "INVALID_JSON";
}

/** Непредвиденная ошибка сервера без деталей исключения. */
@error
model InternalError extends ErrorBody {
  @statusCode statusCode: 500;
  code: "INTERNAL_ERROR";
}

/** Path-параметр типа встречи в админских операциях. */
model AdminEventTypePath {
  /** Идентификатор типа встречи; изменить его нельзя. */
  @path id: string;
}

@tag("Admin")
interface AdminEventTypes {
  /** Список всех типов встреч для админского раздела. */
  @route("/admin/event-types")
  @get
  list(): EventType[];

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

  /** Изменить название, описание и длительность типа встречи. */
  @route("/admin/event-types/{id}")
  @patch
  update(...AdminEventTypePath, @body body: UpdateEventTypeRequest):
    | EventType
    | ValidationError
    | NotFoundError;

  /**
   * Удалить тип встречи. Существующие записи сохраняют снимок названия и
   * длительности, а тип перестаёт быть доступен гостю.
   */
  @route("/admin/event-types/{id}")
  @delete
  remove(...AdminEventTypePath): void | NotFoundError;
}

@tag("Admin")
interface AdminSchedule {
  /** Текущее недельное рабочее время владельца. */
  @route("/admin/schedule")
  @get
  read(): Schedule;

  /** Заменить недельное рабочее время целиком. */
  @route("/admin/schedule")
  @put
  replace(@body body: ReplaceScheduleRequest): Schedule | ValidationError;
}

@tag("Admin")
interface AdminBookings {
  /** Предстоящие активные записи всех типов встреч, отсортированные по началу. */
  @route("/admin/bookings")
  @get
  list(): BookingList;

  /** Отменить запись: слот освобождается, запись исчезает из предстоящих. */
  @route("/admin/bookings/{bookingId}/cancel")
  @post
  cancel(...BookingPath): Booking | NotFoundError | BookingAlreadyCancelled;
}
