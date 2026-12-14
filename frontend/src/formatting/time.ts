/** Подпись календарного дня: дата уже календарная в поясе владельца. */
const dayFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  weekday: 'short',
});

/** Время в часовом поясе владельца: `HH:mm`. */
export function formatTime(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    timeZone,
  }).format(new Date(instant));
}

/** День недели, дата и время в часовом поясе владельца. */
export function formatDayAndTime(instant: string, timeZone: string): string {
  const moment = new Date(instant);
  const date = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    timeZone,
    weekday: 'short',
  }).format(moment);

  return `${date}, ${formatTime(instant, timeZone)}`;
}

/** Подпись дня в ленте окна записи. */
export function formatDayLabel(date: string): string {
  return dayFormatter.format(new Date(`${date}T00:00:00.000Z`));
}
