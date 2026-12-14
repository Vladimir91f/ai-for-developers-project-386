import type {
  Availability,
  AvailabilityDay,
  AvailabilitySlot,
  EventType,
  WorkingInterval,
} from '../api/generated/types.gen';
import type { Booking } from '../store/app-store';

/** Длина окна записи в календарных днях. */
const windowDays = 14;

/** Календарные части момента в заданном часовом поясе. */
type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const timePartsFormatters = new Map<string, Intl.DateTimeFormat>();

/** Форматтер календарных частей для пояса; Intl не любит создание на каждый слот. */
function timePartsFormatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = timePartsFormatters.get(timeZone);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone,
    year: 'numeric',
  });

  timePartsFormatters.set(timeZone, formatter);

  return formatter;
}

/** Разбирает момент на части календаря в часовом поясе `timeZone`. */
function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const values = new Map(
    timePartsFormatterFor(timeZone)
      .formatToParts(instant)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );

  return {
    year: Number(values.get('year')),
    month: Number(values.get('month')),
    day: Number(values.get('day')),
    hour: Number(values.get('hour')),
    minute: Number(values.get('minute')),
    second: Number(values.get('second')),
  };
}

/**
 * Смещение пояса `timeZone` относительно UTC в момент `instant`, в миллисекундах.
 *
 * Сравниваем «настенное» время пояса, прочитанное как UTC, с самим моментом.
 */
function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = zonedParts(instant, timeZone);

  return (
    Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) -
    Math.floor(instant.getTime() / 1000) * 1000
  );
}

/** Календарная дата момента в поясе владельца в формате `YYYY-MM-DD`. */
function localDate(instant: Date, timeZone: string): string {
  const parts = zonedParts(instant, timeZone);

  return [
    String(parts.year).padStart(4, '0'),
    String(parts.month).padStart(2, '0'),
    String(parts.day).padStart(2, '0'),
  ].join('-');
}

/** Прибавляет календарные дни к дате `YYYY-MM-DD`. */
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days));

  return shifted.toISOString().slice(0, 10);
}

/** День недели даты `YYYY-MM-DD`: 1 — понедельник, 7 — воскресенье. */
function weekday(date: string): number {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();

  return day === 0 ? 7 : day;
}

/** Переводит `HH:mm` в минуты от полуночи. */
function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);

  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * Момент UTC для настенного времени `date` + `minutes` в поясе `timeZone`.
 *
 * Смещение уточняется дважды: летнее время и переходы через полночь не должны
 * сдвигать слот на час.
 */
function wallTimeToInstant(date: string, minutes: number, timeZone: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const naive = Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1, 0, minutes);
  const firstGuess = new Date(naive - timeZoneOffsetMs(new Date(naive), timeZone));

  return new Date(naive - timeZoneOffsetMs(firstGuess, timeZone));
}

/** Запись занимает время, если полуинтервалы пересекаются; касание границ — нет. */
function isTaken(startsAt: string, endsAt: string, bookings: readonly Booking[]): boolean {
  return bookings.some(
    (booking) =>
      booking.status === 'active' && booking.startsAt < endsAt && startsAt < booking.endsAt,
  );
}

/** Свободные слоты одного дня: от начала интервала с шагом в длительность типа. */
function slotsOfDay(
  date: string,
  eventType: EventType,
  schedule: readonly WorkingInterval[],
  timeZone: string,
  now: Date,
  bookings: readonly Booking[],
): AvailabilitySlot[] {
  const duration = eventType.durationMinutes;
  const dayIntervals = schedule
    .filter((interval) => interval.weekday === weekday(date))
    .sort((left, right) => left.startTime.localeCompare(right.startTime));

  const slots: AvailabilitySlot[] = [];

  for (const interval of dayIntervals) {
    const intervalStart = minutesOfDay(interval.startTime);
    const intervalEnd = minutesOfDay(interval.endTime);

    // Слот должен целиком помещаться в рабочий интервал.
    for (let start = intervalStart; start + duration <= intervalEnd; start += duration) {
      const instant = wallTimeToInstant(date, start, timeZone);

      // Прошедшие старты и старт ровно «сейчас» не предлагаются.
      if (instant.getTime() <= now.getTime()) {
        continue;
      }

      const startsAt = instant.toISOString();
      const endsAt = new Date(instant.getTime() + duration * 60_000).toISOString();

      if (!isTaken(startsAt, endsAt, bookings)) {
        slots.push({ startsAt, endsAt });
      }
    }
  }

  return slots;
}

export type AvailabilityInput = {
  eventType: EventType;
  schedule: readonly WorkingInterval[];
  timezone: string;
  now: Date;
  bookings: readonly Booking[];
};

/**
 * Доступность типа встречи на 14 календарных дней, начиная с сегодняшнего дня
 * в часовом поясе владельца. Нерабочие дни остаются в окне с пустым списком.
 */
export function buildAvailability({
  eventType,
  schedule,
  timezone,
  now,
  bookings,
}: AvailabilityInput): Availability {
  const today = localDate(now, timezone);
  const days: AvailabilityDay[] = [];

  for (let offset = 0; offset < windowDays; offset += 1) {
    const date = addDays(today, offset);

    days.push({
      date,
      slots: slotsOfDay(date, eventType, schedule, timezone, now, bookings),
    });
  }

  return { timezone, days };
}
