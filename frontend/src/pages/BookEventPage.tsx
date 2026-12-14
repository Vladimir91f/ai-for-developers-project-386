import {
  Alert,
  Button,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Availability, AvailabilityDay, Booking, EventType } from '../api/generated';
import { bookingsCreate, eventTypesAvailability, eventTypesList } from '../api/generated';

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

/** Страница записи на выбранный тип встречи: 14 дней, слоты и форма записи. */
export function BookEventPage() {
  const { eventTypeId } = useParams<{ eventTypeId: string }>();
  const [state, setState] = useState<LoadState>(() =>
    eventTypeId ? { status: 'loading' } : { status: 'not-found' },
  );
  const [selectedDate, setSelectedDate] = useState<string>();
  const [selectedSlot, setSelectedSlot] = useState<string>();
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmed, setConfirmed] = useState<Booking>();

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

  async function handleBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!eventTypeId || !selectedSlot) {
      return;
    }

    setSubmitting(true);
    setConflict(false);
    setFailed(false);

    try {
      const result = await bookingsCreate({
        body: {
          eventTypeId,
          startsAt: selectedSlot,
          guestName,
          guestEmail,
        },
      });

      if (result.data) {
        setConfirmed(result.data);
        return;
      }

      if (result.error?.code === 'SLOT_TAKEN') {
        setConflict(true);
        await reloadAvailability(eventTypeId);
        return;
      }

      setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  /**
   * Заново запрашивает доступность после конфликта.
   * Имя и email остаются, выбранный слот сбрасывается: его мог занять другой гость.
   */
  async function reloadAvailability(id: string) {
    const availability = await eventTypesAvailability({ path: { eventTypeId: id } });
    const data = availability.data;

    if (!data) {
      return;
    }

    setState((previous) =>
      previous.status === 'ready' ? { ...previous, availability: data } : previous,
    );
    setSelectedSlot(undefined);
  }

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
                  onClick={() => {
                    setSelectedDate(day.date);
                    setSelectedSlot(undefined);
                  }}
                >
                  {formatDayLabel(day.date)}
                </Button>
              ))}
            </Group>

            {selectedDay && selectedDay.slots.length > 0 ? (
              <Group gap="sm">
                {selectedDay.slots.map((slot) => (
                  <Button
                    key={slot.startsAt}
                    variant={slot.startsAt === selectedSlot ? 'filled' : 'light'}
                    onClick={() => setSelectedSlot(slot.startsAt)}
                  >
                    {formatSlotTime(slot.startsAt, state.availability.timezone)}
                  </Button>
                ))}
              </Group>
            ) : (
              <Text c="dimmed">На выбранный день свободных слотов нет</Text>
            )}

            {confirmed ? (
              <Alert color="green" title="Вы записаны">
                <Stack gap="sm">
                  <Text>
                    {confirmed.eventTypeTitle},{' '}
                    {formatSlotTime(confirmed.startsAt, state.availability.timezone)}
                  </Text>
                  <Button component={Link} to="/book" variant="light" w="fit-content">
                    Выбрать другое время
                  </Button>
                </Stack>
              </Alert>
            ) : (
              <Stack gap="sm">
                {conflict ? (
                  <Alert color="red" title="Это время уже занято">
                    Слот заняли, пока вы заполняли форму. Свободные слоты обновлены — выберите
                    другое время.
                  </Alert>
                ) : null}

                {failed ? (
                  <Alert color="red" title="Не удалось записаться">
                    Проверьте имя и email и попробуйте ещё раз.
                  </Alert>
                ) : null}

                <form onSubmit={handleBook}>
                  <Stack gap="sm" maw={420}>
                    <TextInput
                      label="Имя"
                      value={guestName}
                      onChange={(event) => setGuestName(event.currentTarget.value)}
                      required
                      maxLength={100}
                    />

                    <TextInput
                      label="Email"
                      type="email"
                      value={guestEmail}
                      onChange={(event) => setGuestEmail(event.currentTarget.value)}
                      required
                      maxLength={254}
                    />

                    <Button type="submit" loading={submitting} disabled={!selectedSlot}>
                      Записаться
                    </Button>
                  </Stack>
                </form>
              </Stack>
            )}
          </>
        ) : null}
      </Stack>
    </Container>
  );
}
