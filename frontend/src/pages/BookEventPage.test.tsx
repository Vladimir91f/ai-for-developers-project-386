import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventTypesAvailability, eventTypesList } from '../api/generated';
import { BookEventPage } from './BookEventPage';

vi.mock('../api/generated', () => ({
  eventTypesAvailability: vi.fn(),
  eventTypesList: vi.fn(),
}));

const introCall = {
  id: 'intro-call',
  title: 'Знакомство',
  description: 'Короткий созвон, чтобы обсудить задачу.',
  durationMinutes: 60,
};

/** Четырнадцать дней с 5 января 2026; слоты есть во вторник и среду. */
const windowDates = Array.from({ length: 14 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 0, 5 + index)).toISOString().slice(0, 10);
  const slots =
    date === '2026-01-06'
      ? [{ startsAt: '2026-01-06T06:00:00.000Z', endsAt: '2026-01-06T07:00:00.000Z' }]
      : date === '2026-01-07'
        ? [{ startsAt: '2026-01-07T09:00:00.000Z', endsAt: '2026-01-07T10:00:00.000Z' }]
        : [];

  return { date, slots };
});

const availability = { timezone: 'Europe/Moscow', days: windowDates };

function renderBookEventPage(eventTypeId = 'intro-call') {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={[`/book/${eventTypeId}`]}>
        <Routes>
          <Route path="/book/:eventTypeId" element={<BookEventPage />} />
        </Routes>
      </MemoryRouter>
    </MantineProvider>,
  );
}

beforeEach(() => {
  vi.mocked(eventTypesList).mockReset();
  vi.mocked(eventTypesAvailability).mockReset();
  vi.mocked(eventTypesList).mockResolvedValue({ data: [introCall], error: undefined } as never);
  vi.mocked(eventTypesAvailability).mockResolvedValue({
    data: availability,
    error: undefined,
  } as never);
});

describe('BookEventPage', () => {
  it('показывает тип встречи, ленту из 14 дней и слоты ближайшего дня со слотами', async () => {
    renderBookEventPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Знакомство' })).toBeDefined();
    expect(screen.getByText('Короткий созвон, чтобы обсудить задачу.')).toBeDefined();
    expect(screen.getByText('60 мин')).toBeDefined();

    expect(screen.getAllByTestId(/^day-/)).toHaveLength(14);

    // В понедельник слотов нет, поэтому открывается вторник: 09:00 по Москве.
    expect(await screen.findByText('09:00')).toBeDefined();
    expect(screen.queryByText('На выбранный день свободных слотов нет')).toBeNull();
  });

  it('переключает слоты при выборе другого дня', async () => {
    renderBookEventPage();

    fireEvent.click(await screen.findByTestId('day-2026-01-07'));

    expect(await screen.findByText('12:00')).toBeDefined();
    expect(screen.queryByText('09:00')).toBeNull();
  });

  it('показывает пустое состояние, когда в выбранный день слотов нет', async () => {
    vi.mocked(eventTypesAvailability).mockResolvedValue({
      data: {
        timezone: 'Europe/Moscow',
        days: windowDates.map((day) => ({ ...day, slots: [] })),
      },
      error: undefined,
    } as never);

    renderBookEventPage();

    expect(await screen.findByText('На выбранный день свободных слотов нет')).toBeDefined();
    expect(screen.queryByTestId('day-2026-01-06')).not.toBeNull();
  });

  it('показывает понятное сообщение, если тип встречи не найден', async () => {
    vi.mocked(eventTypesAvailability).mockResolvedValue({
      data: undefined,
      error: { code: 'NOT_FOUND', message: 'Тип встречи «unknown» не найден.' },
    } as never);

    renderBookEventPage('unknown');

    expect(await screen.findByText('Тип встречи не найден')).toBeDefined();
    expect(screen.getByRole('link', { name: 'К списку типов встреч' }).getAttribute('href')).toBe(
      '/book',
    );
  });

  it('запрашивает доступность выбранного типа встречи', async () => {
    renderBookEventPage();

    await waitFor(() => {
      expect(eventTypesAvailability).toHaveBeenCalledWith({ path: { eventTypeId: 'intro-call' } });
    });
  });
});
