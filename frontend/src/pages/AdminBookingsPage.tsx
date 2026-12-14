import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Modal,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { useCallback, useState } from 'react';
import type { Booking } from '../api/generated';
import { adminBookingsCancel, adminBookingsList } from '../api/generated';
import { AdminTabs } from '../components/AdminTabs';
import { formatDayAndTime } from '../formatting/time';
import { useLoad } from '../hooks/useLoad';

/** Админский экран предстоящих записей: список всех типов и отмена с подтверждением. */
export function AdminBookingsPage() {
  const loadBookings = useCallback(async () => adminBookingsList(), []);
  const { state, reload } = useLoad(loadBookings);
  const [pending, setPending] = useState<Booking>();
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const openConfirmation = (booking: Booking): void => {
    setCancelError(null);
    setPending(booking);
  };

  const closeConfirmation = (): void => {
    setPending(undefined);
  };

  /**
   * Отмена после подтверждения. Даже при ошибке список перечитывается:
   * запись могли отменить в другой вкладке, и предстоящие уже изменились.
   */
  const confirmCancellation = async (): Promise<void> => {
    if (!pending) {
      return;
    }

    setCancelling(true);
    setCancelError(null);

    try {
      const result = await adminBookingsCancel({ path: { bookingId: pending.id } });

      if (result.error) {
        setCancelError(result.error.message);
      }

      setPending(undefined);
      await reload();
    } catch {
      setCancelError('Не удалось отменить запись. Попробуйте ещё раз.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <AdminTabs />

        <Stack gap="xs">
          <Title order={1} size="h2">
            Предстоящие записи
          </Title>

          <Text c="dimmed">
            Все типы встреч в одном списке. Отмена освобождает слот для других гостей.
          </Text>
        </Stack>

        {state.status === 'loading' ? <Loader data-testid="admin-bookings-loader" /> : null}

        {state.status === 'error' ? (
          <Alert color="red" title="Не удалось загрузить предстоящие записи">
            Обновите страницу и попробуйте ещё раз.
          </Alert>
        ) : null}

        {cancelError ? (
          <Alert color="red" title="Не удалось отменить запись">
            {cancelError}
          </Alert>
        ) : null}

        {state.status === 'ready' && state.data.bookings.length === 0 ? (
          <Card withBorder padding="lg" radius="md">
            <Text c="dimmed">Предстоящих записей нет</Text>
          </Card>
        ) : null}

        {state.status === 'ready' && state.data.bookings.length > 0 ? (
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Гость</Table.Th>
                <Table.Th>Email</Table.Th>
                <Table.Th>Тип встречи</Table.Th>
                <Table.Th>Время</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>

            <Table.Tbody>
              {state.data.bookings.map((booking) => (
                <Table.Tr key={booking.id}>
                  <Table.Td>{booking.guestName}</Table.Td>
                  <Table.Td>{booking.guestEmail}</Table.Td>
                  <Table.Td>{booking.eventTypeTitle}</Table.Td>
                  <Table.Td>{formatDayAndTime(booking.startsAt, state.data.timezone)}</Table.Td>
                  <Table.Td>
                    <Button
                      variant="subtle"
                      color="red"
                      aria-label={`Отменить запись: ${booking.guestName}`}
                      onClick={() => openConfirmation(booking)}
                    >
                      Отменить
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        ) : null}
      </Stack>

      <Modal
        opened={pending !== undefined}
        onClose={closeConfirmation}
        title="Отменить запись?"
        transitionProps={{ duration: 0 }}
      >
        {pending && state.status === 'ready' ? (
          <Stack gap="md">
            <Text>
              Запись «{pending.eventTypeTitle}» гостя {pending.guestName} на{' '}
              {formatDayAndTime(pending.startsAt, state.data.timezone)} будет отменена. Слот снова
              станет свободным.
            </Text>

            <Group justify="flex-end">
              <Button variant="default" onClick={closeConfirmation}>
                Не отменять
              </Button>

              <Button color="red" loading={cancelling} onClick={() => void confirmCancellation()}>
                Отменить запись
              </Button>
            </Group>
          </Stack>
        ) : null}
      </Modal>
    </Container>
  );
}
