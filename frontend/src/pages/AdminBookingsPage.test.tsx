import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, BookingList } from '../api/generated';
import { adminBookingsCancel, adminBookingsList } from '../api/generated';
import { AdminBookingsPage } from './AdminBookingsPage';

vi.mock('../api/generated', () => ({
  adminBookingsList: vi.fn(),
  adminBookingsCancel: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(adminBookingsList).mockReset();
  vi.mocked(adminBookingsCancel).mockReset();
});

const annaBooking: Booking = {
  id: 'booking-1',
  eventTypeId: 'intro-call',
  eventTypeTitle: 'Знакомство',
  durationMinutes: 60,
  startsAt: '2026-01-05T06:00:00.000Z',
  endsAt: '2026-01-05T07:00:00.000Z',
  guestName: 'Анна Петрова',
  guestEmail: 'anna@example.com',
  status: 'active',
  createdAt: '2026-01-04T09:00:00.000Z',
};

const ivanBooking: Booking = {
  id: 'booking-2',
  eventTypeId: 'deep-dive',
  eventTypeTitle: 'Разбор задачи',
  durationMinutes: 30,
  startsAt: '2026-01-05T07:00:00.000Z',
  endsAt: '2026-01-05T07:30:00.000Z',
  guestName: 'Иван Петров',
  guestEmail: 'ivan@example.com',
  status: 'active',
  createdAt: '2026-01-04T09:00:00.000Z',
};

function bookingList(bookings: Booking[]): BookingList {
  return { timezone: 'Europe/Moscow', bookings };
}

function renderBookingsPage() {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={['/admin/bookings']}>
        <AdminBookingsPage />
      </MemoryRouter>
    </MantineProvider>,
  );
}

describe('AdminBookingsPage', () => {
  it('показывает пустое состояние, когда предстоящих записей нет', async () => {
    vi.mocked(adminBookingsList).mockResolvedValue({
      data: bookingList([]),
      error: undefined,
    } as never);

    renderBookingsPage();

    expect(await screen.findByText('Предстоящих записей нет')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Предстоящие записи' })).toBeDefined();

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Типы встреч',
      'Рабочее время',
      'Предстоящие записи',
    ]);
  });

  it('показывает гостя, email, тип встречи и время в поясе владельца', async () => {
    vi.mocked(adminBookingsList).mockResolvedValue({
      data: bookingList([annaBooking, ivanBooking]),
      error: undefined,
    } as never);

    renderBookingsPage();

    expect(await screen.findByRole('cell', { name: 'Анна Петрова' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'anna@example.com' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Знакомство' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Иван Петров' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Разбор задачи' })).toBeDefined();

    // 09:00 и 10:00 по Москве: время записи показывается в поясе владельца.
    expect(screen.getByRole('cell', { name: /09:00/ })).toBeDefined();
    expect(screen.getByRole('cell', { name: /10:00/ })).toBeDefined();
  });

  it('отменяет запись только после подтверждения и убирает её из списка', async () => {
    vi.mocked(adminBookingsList)
      .mockResolvedValueOnce({ data: bookingList([annaBooking]), error: undefined } as never)
      .mockResolvedValueOnce({ data: bookingList([]), error: undefined } as never);
    vi.mocked(adminBookingsCancel).mockResolvedValue({
      data: { ...annaBooking, status: 'cancelled' },
      error: undefined,
    } as never);

    renderBookingsPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Отменить запись: Анна Петрова' }));

    const dialog = within(await screen.findByRole('dialog'));

    expect(dialog.getByText(/Анна Петрова/)).toBeDefined();

    // До подтверждения запрос не отправляется.
    expect(adminBookingsCancel).not.toHaveBeenCalled();

    fireEvent.click(dialog.getByRole('button', { name: 'Отменить запись' }));

    await waitFor(() => {
      expect(adminBookingsCancel).toHaveBeenCalledWith({ path: { bookingId: 'booking-1' } });
    });

    expect(await screen.findByText('Предстоящих записей нет')).toBeDefined();
  });

  it('закрывает подтверждение без отмены записи', async () => {
    vi.mocked(adminBookingsList).mockResolvedValue({
      data: bookingList([annaBooking]),
      error: undefined,
    } as never);

    renderBookingsPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Отменить запись: Анна Петрова' }));

    const dialog = within(await screen.findByRole('dialog'));

    fireEvent.click(dialog.getByRole('button', { name: 'Не отменять' }));

    expect(adminBookingsCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('cell', { name: 'Анна Петрова' })).toBeDefined();
  });

  it('показывает ошибку, когда запись уже отменена, и обновляет список', async () => {
    vi.mocked(adminBookingsList)
      .mockResolvedValueOnce({ data: bookingList([annaBooking]), error: undefined } as never)
      .mockResolvedValueOnce({ data: bookingList([]), error: undefined } as never);
    vi.mocked(adminBookingsCancel).mockResolvedValue({
      data: undefined,
      error: {
        code: 'BOOKING_ALREADY_CANCELLED',
        message: 'Запись уже отменена. Слот свободен для нового гостя.',
      },
    } as never);

    renderBookingsPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Отменить запись: Анна Петрова' }));

    const dialog = within(await screen.findByRole('dialog'));

    fireEvent.click(dialog.getByRole('button', { name: 'Отменить запись' }));

    expect(await screen.findByText('Не удалось отменить запись')).toBeDefined();
    expect(screen.getByText('Запись уже отменена. Слот свободен для нового гостя.')).toBeDefined();
    expect(await screen.findByText('Предстоящих записей нет')).toBeDefined();
  });
});
