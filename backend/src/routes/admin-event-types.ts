import type { FastifyPluginAsync } from 'fastify';
import { EventTypeSchema, UpdateEventTypeRequestSchema } from '../api/generated/schemas.gen';
import type {
  EventType,
  EventTypeIdTaken,
  NotFoundError,
  UpdateEventTypeRequest,
  ValidationError,
} from '../api/generated/types.gen';
import {
  eventTypeIdTakenSchema,
  notFoundSchema,
  toFieldValidationError,
  toNotFoundError,
  validationErrorSchema,
} from '../errors';
import type { AppStore } from '../store/app-store';

/** Проверяет, что длительность кратна 5 минутам; иначе собирает ошибку 400. */
function durationValidationError(eventType: {
  durationMinutes: number;
}): ValidationError | undefined {
  if (eventType.durationMinutes % 5 !== 0) {
    return toFieldValidationError([
      {
        field: 'durationMinutes',
        message: 'Длительность должна быть кратна 5 минутам.',
      },
    ]);
  }

  return undefined;
}

/**
 * Админские эндпоинты типов встреч.
 * Реализация соответствует контракту `AdminEventTypes` из api-contract/main.tsp.
 */
export function adminEventTypesRoutes(store: AppStore): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/admin/event-types',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Список типов встреч для владельца',
          description: 'Все типы встреч владельца в админском разделе.',
          response: {
            200: { type: 'array', items: EventTypeSchema },
          },
        },
      },
      async (): Promise<EventType[]> => store.eventTypes,
    );

    app.post(
      '/admin/event-types',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Создать тип встречи',
          description: 'Добавляет новый тип встречи в календарь владельца.',
          body: EventTypeSchema,
          response: {
            201: EventTypeSchema,
            400: validationErrorSchema,
            409: eventTypeIdTakenSchema,
          },
        },
      },
      async (request, reply): Promise<EventType> => {
        const eventType = request.body as EventType;
        const durationError = durationValidationError(eventType);

        if (durationError) {
          return reply.code(400).send(durationError);
        }

        // Проверка и вставка синхронны: второй запрос увидит первую запись.
        if (store.eventTypes.some((existing) => existing.id === eventType.id)) {
          return reply.code(409).send({
            code: 'EVENT_TYPE_ID_TAKEN',
            message: `Тип встречи «${eventType.id}» уже существует.`,
          } satisfies EventTypeIdTaken);
        }

        store.eventTypes.push(eventType);

        return reply.code(201).send(eventType);
      },
    );

    app.patch(
      '/admin/event-types/:id',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Изменить тип встречи',
          description:
            'Меняет название, описание и длительность. Идентификатор и существующие записи не меняются.',
          params: {
            type: 'object',
            required: ['id'],
            properties: { id: { type: 'string' } },
          },
          body: UpdateEventTypeRequestSchema,
          response: {
            200: EventTypeSchema,
            400: validationErrorSchema,
            404: notFoundSchema,
          },
        },
      },
      async (request, reply): Promise<EventType | NotFoundError | ValidationError> => {
        const { id } = request.params as { id: string };
        const eventType = request.body as UpdateEventTypeRequest;
        const index = store.eventTypes.findIndex((candidate) => candidate.id === id);

        if (index === -1) {
          return reply.code(404).send(toNotFoundError(`Тип встречи «${id}» не найден.`));
        }

        const durationError = durationValidationError(eventType);

        if (durationError) {
          return reply.code(400).send(durationError);
        }

        // Идентификатор берётся из пути: смена id через тело недоступна.
        // Записи хранят снимок и не пересчитываются при изменении длительности.
        const updated: EventType = { ...eventType, id };
        store.eventTypes[index] = updated;

        return reply.code(200).send(updated);
      },
    );

    app.delete(
      '/admin/event-types/:id',
      {
        schema: {
          tags: ['Admin'],
          summary: 'Удалить тип встречи',
          description:
            'Удаляет тип из выдачи гостю. Существующие записи сохраняют снимок названия и длительности.',
          params: {
            type: 'object',
            required: ['id'],
            properties: { id: { type: 'string' } },
          },
          response: {
            204: { type: 'null' },
            404: notFoundSchema,
          },
        },
      },
      async (request, reply): Promise<NotFoundError | undefined> => {
        const { id } = request.params as { id: string };
        const index = store.eventTypes.findIndex((candidate) => candidate.id === id);

        if (index === -1) {
          return reply.code(404).send(toNotFoundError(`Тип встречи «${id}» не найден.`));
        }

        // Записи не удаляются: они хранят снимок типа и остаются у владельца.
        store.eventTypes.splice(index, 1);

        return reply.code(204).send();
      },
    );
  };
}
