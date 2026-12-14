import type { EventType, WorkingInterval } from '../api/generated/types.gen';

/** Профиль владельца календаря. В MVP он один и без аутентификации. */
type OwnerProfile = {
  id: string;
  name: string;
  /** Часовой пояс отображения и расчёта слотов. */
  timezone: string;
};

/** Статус записи: активная запись занимает время, отменённая — нет. */
type BookingStatus = 'active' | 'cancelled';

/**
 * Запись в хранилище.
 *
 * Полная форма появится в контракте вместе с операциями записи; расчёту
 * доступности нужны только занимаемый интервал и статус.
 */
export type Booking = {
  id: string;
  eventTypeId: string;
  /** Начало интервала в UTC, ISO 8601. */
  startsAt: string;
  /** Конец интервала в UTC, ISO 8601. */
  endsAt: string;
  status: BookingStatus;
};

/** Состояние приложения в памяти процесса. */
export type AppStore = {
  owner: OwnerProfile;
  /** Недельное рабочее время; интервалы повторяются каждую неделю. */
  schedule: WorkingInterval[];
  eventTypes: EventType[];
  bookings: Booking[];
  /** Текущий момент; инъекция часов делает окно записи детерминированным. */
  now: () => Date;
};

/** Начальное состояние хранилища и тестовые швы. */
export type CreateAppStoreOptions = {
  /** Часы приложения; по умолчанию системное время. */
  now?: () => Date;
  /** Начальные записи: шов для проверки занятости до появления операций записи. */
  bookings?: readonly Booking[];
};

/** Расписание по умолчанию: Пн–Пт 09:00–18:00. */
function defaultSchedule(): WorkingInterval[] {
  return [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: '09:00', endTime: '18:00' }));
}

/**
 * Создаёт хранилище на инстанс приложения.
 *
 * Типы встреч не сеются: владелец создаёт их сам. Рестарт очищает всё,
 * кроме профиля и расписания, — осознанное ограничение MVP.
 */
export function createAppStore({
  now = () => new Date(),
  bookings = [],
}: CreateAppStoreOptions = {}): AppStore {
  return {
    owner: { id: 'owner', name: 'Владелец календаря', timezone: 'Europe/Moscow' },
    schedule: defaultSchedule(),
    eventTypes: [],
    bookings: [...bookings],
    now,
  };
}
