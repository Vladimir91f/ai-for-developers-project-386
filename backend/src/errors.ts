import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ErrorBodySchema, FieldViolationSchema } from './api/generated/schemas.gen';
import type {
  BookingAlreadyCancelled,
  FieldViolation,
  InternalError,
  InvalidJsonError,
  NotFoundError,
  SlotTaken,
  ValidationError,
} from './api/generated/types.gen';

/** Коды ошибок, для которых контракт задаёт единое тело `{ code, message }`. */
type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'EVENT_TYPE_ID_TAKEN'
  | 'SLOT_TAKEN'
  | 'NOT_FOUND'
  | 'BOOKING_ALREADY_CANCELLED'
  | 'INVALID_JSON'
  | 'INTERNAL_ERROR';

/**
 * JSON-схема тела ошибки с фиксированным кодом для сериализации Fastify.
 *
 * Сгенерированные схемы ошибок ссылаются на `ErrorBody` через `allOf`/`$ref`,
 * а сериализатор Fastify не разрешает такие ссылки без регистрации всех
 * компонентов. Поэтому схема собирается из сгенерированных частей и остаётся
 * самодостаточной.
 */
function errorSchema<const Code extends ErrorCode>(code: Code) {
  return {
    type: 'object',
    required: ['code', 'message'],
    properties: {
      ...ErrorBodySchema.properties,
      code: { type: 'string', enum: [code] },
    },
  } as const;
}

/** JSON-схема ошибки `VALIDATION_ERROR` с деталями по полям. */
export const validationErrorSchema = {
  ...errorSchema('VALIDATION_ERROR'),
  properties: {
    ...errorSchema('VALIDATION_ERROR').properties,
    details: { type: 'array', items: FieldViolationSchema },
  },
} as const;

/** JSON-схема ошибки `EVENT_TYPE_ID_TAKEN` для сериализации Fastify. */
export const eventTypeIdTakenSchema = errorSchema('EVENT_TYPE_ID_TAKEN');

/** JSON-схема ошибки `SLOT_TAKEN` для сериализации Fastify. */
export const slotTakenSchema = errorSchema('SLOT_TAKEN');

/** JSON-схема ошибки `NOT_FOUND` для сериализации Fastify. */
export const notFoundSchema = errorSchema('NOT_FOUND');

/** JSON-схема ошибки `BOOKING_ALREADY_CANCELLED` для сериализации Fastify. */
export const bookingAlreadyCancelledSchema = errorSchema('BOOKING_ALREADY_CANCELLED');

/** Ошибка схемы в формате Ajv: нужное подмножество полей. */
type SchemaViolation = {
  instancePath?: string;
  keyword?: string;
  message?: string;
  params?: Record<string, unknown>;
};

/** Имя поля из пути Ajv: `/intervals/0/weekday` -> `intervals[0].weekday`, пустой путь -> `body`. */
function fieldOf(violation: SchemaViolation): string {
  const path = violation.instancePath ?? '';

  if (violation.keyword === 'required') {
    const missing = violation.params?.['missingProperty'];
    if (typeof missing === 'string') {
      return path === '' ? missing : `${toFieldPath(path)}.${missing}`;
    }
  }

  return path === '' ? 'body' : toFieldPath(path);
}

/** Превращает JSON Pointer из Ajv в привычный путь поля с индексами массива. */
function toFieldPath(path: string): string {
  return path
    .replace(/^\//, '')
    .split('/')
    .reduce((result, segment) => {
      if (/^\d+$/.test(segment)) {
        return `${result}[${segment}]`;
      }

      return result === '' ? segment : `${result}.${segment}`;
    }, '');
}

/** Последний сегмент пути поля: `intervals[0].startTime` -> `startTime`. */
function propertyOf(field: string): string {
  const separator = field.lastIndexOf('.');

  return separator === -1 ? field : field.slice(separator + 1);
}

/** Понятное гостю и владельцу объяснение вместо английского текста Ajv. */
function messageOf(violation: SchemaViolation, field: string): string {
  const limit = violation.params?.['limit'];

  switch (violation.keyword) {
    case 'required':
      return 'Поле обязательно.';
    case 'minLength':
      return `Слишком короткое значение: минимум ${String(limit)}.`;
    case 'maxLength':
      return `Слишком длинное значение: максимум ${String(limit)}.`;
    case 'pattern':
      // Один и тот же JSON Schema keyword обслуживает slug и время: текст
      // выбирается по полю, а не по типу проверки.
      switch (propertyOf(field)) {
        case 'startTime':
        case 'endTime':
          return 'Время в формате HH:mm.';
        case 'id':
          return 'Допустимы только строчные латинские буквы, цифры и дефисы.';
        default:
          return 'Некорректный формат значения.';
      }
    case 'minimum':
      return `Значение должно быть не меньше ${String(limit)}.`;
    case 'maximum':
      return `Значение должно быть не больше ${String(limit)}.`;
    case 'type':
      return 'Неверный тип значения.';
    case 'format':
      return 'Некорректный формат значения.';
    case 'minItems':
      return 'Нужен хотя бы один элемент.';
    default:
      return 'Некорректное значение.';
  }
}

/** Собирает тело `400 VALIDATION_ERROR` из проблем по полям. */
export function toFieldValidationError(details: readonly FieldViolation[]): ValidationError {
  return {
    code: 'VALIDATION_ERROR',
    message: 'Проверьте данные формы.',
    details: [...details],
  };
}

/** Собирает тело `404 NOT_FOUND`. */
export function toNotFoundError(message: string): NotFoundError {
  return { code: 'NOT_FOUND', message };
}

/** Собирает тело `409 SLOT_TAKEN`. */
export function toSlotTakenError(): SlotTaken {
  return {
    code: 'SLOT_TAKEN',
    message: 'Это время уже занято другой записью. Выберите другой слот.',
  };
}

/** Собирает тело `409 BOOKING_ALREADY_CANCELLED`. */
export function toBookingAlreadyCancelledError(): BookingAlreadyCancelled {
  return {
    code: 'BOOKING_ALREADY_CANCELLED',
    message: 'Запись уже отменена. Слот свободен для нового гостя.',
  };
}

/** Собирает тело `400 INVALID_JSON`. */
function toInvalidJsonError(): InvalidJsonError {
  return {
    code: 'INVALID_JSON',
    message: 'Тело запроса должно быть корректным JSON.',
  };
}

/** Собирает тело `500 INTERNAL_ERROR` без деталей исключения. */
function toInternalError(): InternalError {
  return {
    code: 'INTERNAL_ERROR',
    message: 'Внутренняя ошибка сервера. Попробуйте ещё раз.',
  };
}

/** Превращает ошибки схемы в единое тело ошибки контракта. */
function toValidationError(violations: readonly SchemaViolation[]): ValidationError {
  return toFieldValidationError(
    violations.map((violation) => {
      const field = fieldOf(violation);

      return { field, message: messageOf(violation, field) };
    }),
  );
}

/** Ошибки разбора тела запроса, которые Fastify помечает кодами `FST_ERR_CTP_*`. */
const invalidJsonCodes = new Set(['FST_ERR_CTP_INVALID_JSON_BODY', 'FST_ERR_CTP_EMPTY_JSON_BODY']);

/**
 * Единое тело ошибки для всех маршрутов.
 *
 * Валидация Fastify/Ajv становится `400 VALIDATION_ERROR` с деталями по полям,
 * битый JSON — `400 INVALID_JSON`, неизвестный маршрут — `404 NOT_FOUND`,
 * остальные исключения — `500 INTERNAL_ERROR` без текста исключения.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply): FastifyReply =>
    reply.code(404).send(toNotFoundError(`Маршрут ${request.method} ${request.url} не найден.`)),
  );

  app.setErrorHandler(
    (error: FastifyError, request: FastifyRequest, reply: FastifyReply): FastifyReply => {
      if (error.validation) {
        const violations = error.validation as unknown as readonly SchemaViolation[];
        return reply.code(400).send(toValidationError(violations));
      }

      if (typeof error.code === 'string' && invalidJsonCodes.has(error.code)) {
        return reply.code(400).send(toInvalidJsonError());
      }

      request.log.error(error);
      return reply.code(500).send(toInternalError());
    },
  );
}
