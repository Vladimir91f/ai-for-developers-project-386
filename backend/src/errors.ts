import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ErrorBodySchema, FieldViolationSchema } from './api/generated/schemas.gen';
import type {
  BookingAlreadyCancelled,
  FieldViolation,
  NotFoundError,
  SlotTaken,
  ValidationError,
} from './api/generated/types.gen';

/**
 * JSON-схемы тел ошибок для сериализации Fastify.
 *
 * Сгенерированные схемы ошибок ссылаются на `ErrorBody` через `allOf`/`$ref`,
 * а сериализатор Fastify не разрешает такие ссылки без регистрации всех
 * компонентов. Поэтому схема собирается из сгенерированных частей и остаётся
 * самодостаточной.
 */
export const validationErrorSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    ...ErrorBodySchema.properties,
    code: { type: 'string', enum: ['VALIDATION_ERROR'] },
    details: { type: 'array', items: FieldViolationSchema },
  },
} as const;

/** JSON-схема ошибки `EVENT_TYPE_ID_TAKEN` для сериализации Fastify. */
export const eventTypeIdTakenSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    ...ErrorBodySchema.properties,
    code: { type: 'string', enum: ['EVENT_TYPE_ID_TAKEN'] },
  },
} as const;

/** JSON-схема ошибки `SLOT_TAKEN` для сериализации Fastify. */
export const slotTakenSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    ...ErrorBodySchema.properties,
    code: { type: 'string', enum: ['SLOT_TAKEN'] },
  },
} as const;

/** JSON-схема ошибки `NOT_FOUND` для сериализации Fastify. */
export const notFoundSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    ...ErrorBodySchema.properties,
    code: { type: 'string', enum: ['NOT_FOUND'] },
  },
} as const;

/** JSON-схема ошибки `BOOKING_ALREADY_CANCELLED` для сериализации Fastify. */
export const bookingAlreadyCancelledSchema = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    ...ErrorBodySchema.properties,
    code: { type: 'string', enum: ['BOOKING_ALREADY_CANCELLED'] },
  },
} as const;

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

/** Понятное гостю и владельцу объяснение вместо английского текста Ajv. */
function messageOf(violation: SchemaViolation): string {
  const limit = violation.params?.['limit'];

  switch (violation.keyword) {
    case 'required':
      return 'Поле обязательно.';
    case 'minLength':
      return `Слишком короткое значение: минимум ${String(limit)}.`;
    case 'maxLength':
      return `Слишком длинное значение: максимум ${String(limit)}.`;
    case 'pattern':
      return 'Допустимы только строчные латинские буквы, цифры и дефисы.';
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

/** Превращает ошибки схемы в единое тело ошибки контракта. */
function toValidationError(violations: readonly SchemaViolation[]): ValidationError {
  return toFieldValidationError(
    violations.map((violation) => ({
      field: fieldOf(violation),
      message: messageOf(violation),
    })),
  );
}

/**
 * Единое тело ошибки для всех маршрутов.
 * Ошибки валидации Fastify/Ajv становятся `400 VALIDATION_ERROR` с деталями по полям.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler(
    (error: FastifyError, request: FastifyRequest, reply: FastifyReply): FastifyReply => {
      if (error.validation) {
        const violations = error.validation as unknown as readonly SchemaViolation[];
        return reply.code(400).send(toValidationError(violations));
      }

      request.log.error(error);
      return reply.send(error);
    },
  );
}
