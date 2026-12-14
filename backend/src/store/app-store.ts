import type { Booking, EventType, WorkingInterval } from '../api/generated/types.gen';

/** Профиль владельца календаря. В MVP он один и без аутентификации. */
type OwnerProfile = {
  id: string;
  name: string;
  /** Часовой пояс отображения и расчёта слотов. */
  timezone: string;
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

/** Начальное состояние хранилища. */
export type CreateAppStoreOptions = {
  /** Часы приложения; по умолчанию системное время. */
  now?: () => Date;
};

/** Рабочее время по умолчанию: Пн–Пт 09:00–18:00. */
function defaultSchedule(): WorkingInterval[] {
  return [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: '09:00', endTime: '18:00' }));
}

/**
 * Создаёт хранилище на инстанс приложения.
 *
 * Типы встреч не сеются: владелец создаёт их сам. Рестарт очищает всё,
 * кроме профиля и рабочего времени, — осознанное ограничение MVP.
 */
export function createAppStore({ now = () => new Date() }: CreateAppStoreOptions = {}): AppStore {
  return {
    owner: { id: 'owner', name: 'Владелец календаря', timezone: 'Europe/Moscow' },
    schedule: defaultSchedule(),
    eventTypes: [],
    bookings: [],
    now,
  };
}
