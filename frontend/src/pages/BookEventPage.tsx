import { Alert, Badge, Button, Container, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Availability, AvailabilityDay, EventType } from '../api/generated';
import { eventTypesAvailability, eventTypesList } from '../api/generated';

type LoadState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'failed' }
  | { status: 'ready'; eventType: EventType; availability: Availability };

const dayFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  weekday: 'short',
});

/** Подпись дня: дата уже календарная в поясе владельца, её не надо пересчитывать. */
function formatDayLabel(date: string): string {
  return dayFormatter.format(new Date(`${date}T00:00:00.000Z`));
}

/** Время слота в часовом поясе владельца. */
function formatSlotTime(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    timeZone,
  }).format(new Date(instant));
}

/** День, который открывается первым: ближайший со слотами, иначе первый в окне. */
function initialDate(days: readonly AvailabilityDay[]): string | undefined {
  return (days.find((day) => day.slots.length > 0) ?? days[0])?.date;
}

/** Страница записи на выбранный тип встречи: 14 дней и свободные слоты. */
export function BookEventPage() {
  const { eventTypeId } = useParams<{ eventTypeId: string }>();
  const [state, setState] = useState<LoadState>(() =>
    eventTypeId ? { status: 'loading' } : { status: 'not-found' },
  );
  const [selectedDate, setSelectedDate] = useState<string>();

  useEffect(() => {
    let active = true;

    if (!eventTypeId) {
      return;
    }

    Promise.all([eventTypesList(), eventTypesAvailability({ path: { eventTypeId } })])
      .then(([types, availability]) => {
        if (!active) {
          return;
        }

        const eventType = types.data?.find((candidate) => candidate.id === eventTypeId);

        if (!eventType) {
          setState({ status: 'not-found' });
          return;
        }

        if (!availability.data) {
          setState(
            availability.error?.code === 'NOT_FOUND'
              ? { status: 'not-found' }
              : { status: 'failed' },
          );
          return;
        }

        setSelectedDate(initialDate(availability.data.days));
        setState({ status: 'ready', eventType, availability: availability.data });
      })
      .catch(() => {
        if (active) {
          setState({ status: 'failed' });
        }
      });

    return () => {
      active = false;
    };
  }, [eventTypeId]);

  const selectedDay =
    state.status === 'ready'
      ? state.availability.days.find((day) => day.date === selectedDate)
      : undefined;

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <Button component={Link} to="/book" variant="subtle" w="fit-content">
          К списку типов встреч
        </Button>

        {state.status === 'loading' ? <Loader data-testid="availability-loader" /> : null}

        {state.status === 'failed' ? (
          <Alert color="red" title="Не удалось загрузить свободные слоты">
            Обновите страницу и попробуйте ещё раз.
          </Alert>
        ) : null}

        {state.status === 'not-found' ? (
          <Alert color="yellow" title="Тип встречи не найден">
            Вернитесь к списку типов встреч и выберите другой формат.
          </Alert>
        ) : null}

        {state.status === 'ready' ? (
          <>
            <Stack gap="xs">
              <Title order={1} size="h2">
                {state.eventType.title}
              </Title>

              <Text c="dimmed">{state.eventType.description}</Text>

              <Text fw={600}>{state.eventType.durationMinutes} мин</Text>

              <Text size="sm" c="dimmed">
                Время указано в часовом поясе владельца: {state.availability.timezone}.
              </Text>
            </Stack>

            <Group gap="xs" wrap="nowrap" style={{ overflowX: 'auto' }}>
              {state.availability.days.map((day) => (
                <Button
                  key={day.date}
                  data-testid={`day-${day.date}`}
                  variant={day.date === selectedDate ? 'filled' : 'default'}
                  onClick={() => setSelectedDate(day.date)}
                >
                  {formatDayLabel(day.date)}
                </Button>
              ))}
            </Group>

            {selectedDay && selectedDay.slots.length > 0 ? (
              <Group gap="sm">
                {selectedDay.slots.map((slot) => (
                  <Badge key={slot.startsAt} size="lg" variant="light">
                    {formatSlotTime(slot.startsAt, state.availability.timezone)}
                  </Badge>
                ))}
              </Group>
            ) : (
              <Text c="dimmed">На выбранный день свободных слотов нет</Text>
            )}
          </>
        ) : null}
      </Stack>
    </Container>
  );
}
