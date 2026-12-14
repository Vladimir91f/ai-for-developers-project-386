import type { FastifyPluginAsync } from 'fastify';
import { WorkingIntervalSchema } from '../api/generated/schemas.gen';
import type {
  FieldViolation,
  ReplaceScheduleRequest,
  Schedule,
  ValidationError,
  WorkingInterval,
} from '../api/generated/types.gen';
import { toFieldValidationError, validationErrorSchema } from '../errors';
import type { AppStore } from '../store/app-store';

/**
 * JSON-схемы рабочего времени для Fastify.
 *
 * Сгенерированные `ScheduleSchema` и `ReplaceScheduleRequestSchema` ссылаются на
 * `WorkingInterval` через `$ref`, а сериализатор Fastify не разрешает такие
 * ссылки без регистрации всех компонентов. Поэтому схемы собираются из
 * сгенерированной `WorkingIntervalSchema` и остаются самодостаточными.
 */
const scheduleSchema = {
  type: 'object',
  required: ['timezone', 'intervals'],
  properties: {
    timezone: { type: 'string' },
    intervals: { type: 'array', items: WorkingIntervalSchema },
  },
} as const;

const replaceScheduleRequestSchema = {
  type: 'object',
  required: ['intervals'],
  properties: {
    intervals: { type: 'array', minItems: 1, items: WorkingIntervalSchema },
  },
} as const;

/** Текущее рабочее время владельца: часовой пояс и недельные интервалы. */
function currentSchedule(store: AppStore): Schedule {
  return {
    timezone: store.owner.timezone,
    intervals: store.schedule,
  };
}

/**
 * Смысловые проверки рабочего времени, которые не выражаются JSON Schema:
 * начало раньше конца и отсутствие пересечений внутри одного дня.
 */
function scheduleViolations(intervals: readonly WorkingInterval[]): FieldViolation[] {
  const violations: FieldViolation[] = [];

  intervals.forEach((interval, index) => {
    if (interval.startTime >= interval.endTime) {
      violations.push({
        field: `intervals[${index}].endTime`,
        message: 'Конец интервала должен быть позже начала.',
      });
    }
  });

  const validByWeekday = new Map<number, { index: number; interval: WorkingInterval }[]>();

  intervals.forEach((interval, index) => {
    if (interval.startTime >= interval.endTime) {
      return;
    }

    const intervalsOfDay = validByWeekday.get(interval.weekday) ?? [];
    intervalsOfDay.push({ index, interval });
    validByWeekday.set(interval.weekday, intervalsOfDay);
  });

  for (const intervalsOfDay of validByWeekday.values()) {
    intervalsOfDay.sort((left, right) =>
      left.interval.startTime.localeCompare(right.interval.startTime),
    );

    let latestEnd = intervalsOfDay[0]?.interval.endTime ?? '';

    for (let position = 1; position < intervalsOfDay.length; position += 1) {
      const current = intervalsOfDay[position];

      if (current && current.interval.startTime < latestEnd) {
        // Касание границ пересечением не считается: 09:00–12:00 и 12:00–18:00 допустимы.
        violations.push({
          field: `intervals[${current.index}].startTime`,
          message: 'Интервал пересекается с другим интервалом этого дня.',
        });
      }

      if (current && current.interval.endTime > latestEnd) {
        latestEnd = current.interval.endTime;
      }
    }
  }

  return violations;
}

/**
 * Админские эндпоинты недельного рабочего времени.
 * Реализация соответствует контракту `AdminSchedule` из api-contract/main.tsp.
 */
export function adminScheduleRoutes(store: AppStore): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/admin/schedule',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Текущее недельное рабочее время',
          description: 'Возвращает часовой пояс владельца и интервалы по дням недели.',
          response: { 200: scheduleSchema },
        },
      },
      async (): Promise<Schedule> => currentSchedule(store),
    );

    app.put(
      '/admin/schedule',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Заменить недельное рабочее время',
          description: 'Заменяет рабочее время целиком после проверки интервалов.',
          body: replaceScheduleRequestSchema,
          response: {
            200: scheduleSchema,
            400: validationErrorSchema,
          },
        },
      },
      async (request, reply): Promise<Schedule> => {
        const body = request.body as ReplaceScheduleRequest;
        const violations = scheduleViolations(body.intervals);

        if (violations.length > 0) {
          const error: ValidationError = toFieldValidationError(violations);
          return reply.code(400).send(error);
        }

        // Замена целиком и без `await`: гости видят либо старое, либо новое рабочее время.
        store.schedule = body.intervals;

        return reply.code(200).send(currentSchedule(store));
      },
    );
  };
}
