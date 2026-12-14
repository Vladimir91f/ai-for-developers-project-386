import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminScheduleRead, adminScheduleReplace } from '../api/generated';
import { AdminSchedulePage } from './AdminSchedulePage';

vi.mock('../api/generated', () => ({
  adminScheduleRead: vi.fn(),
  adminScheduleReplace: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(adminScheduleRead).mockReset();
  vi.mocked(adminScheduleReplace).mockReset();
});

const weekdaySchedule = {
  timezone: 'Europe/Moscow',
  intervals: [
    { weekday: 1, startTime: '09:00', endTime: '18:00' },
    { weekday: 2, startTime: '10:00', endTime: '13:00' },
  ],
};

function renderSchedulePage() {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={['/admin/schedule']}>
        <AdminSchedulePage />
      </MemoryRouter>
    </MantineProvider>,
  );
}

describe('AdminSchedulePage', () => {
  it('показывает сохранённое рабочее время и часовой пояс', async () => {
    vi.mocked(adminScheduleRead).mockResolvedValue({
      data: weekdaySchedule,
      error: undefined,
    } as never);

    renderSchedulePage();

    expect(await screen.findByText('Часовой пояс: Europe/Moscow')).toBeDefined();

    const weekdays = screen.getAllByLabelText('День недели') as HTMLSelectElement[];
    expect(weekdays.map((select) => select.value)).toEqual(['1', '2']);

    const starts = screen.getAllByLabelText('Начало') as HTMLInputElement[];
    expect(starts.map((input) => input.value)).toEqual(['09:00', '10:00']);

    const ends = screen.getAllByLabelText('Конец') as HTMLInputElement[];
    expect(ends.map((input) => input.value)).toEqual(['18:00', '13:00']);
  });

  it('добавляет и удаляет интервалы, не теряя остальные', async () => {
    vi.mocked(adminScheduleRead).mockResolvedValue({
      data: weekdaySchedule,
      error: undefined,
    } as never);

    renderSchedulePage();

    await screen.findByText('Часовой пояс: Europe/Moscow');

    fireEvent.click(screen.getByRole('button', { name: 'Добавить интервал' }));

    expect(screen.getAllByLabelText('День недели')).toHaveLength(3);

    fireEvent.click(screen.getAllByRole('button', { name: 'Удалить интервал' })[1]);

    expect(screen.getAllByLabelText('День недели')).toHaveLength(2);

    const starts = screen.getAllByLabelText('Начало') as HTMLInputElement[];
    expect(starts.map((input) => input.value)).toEqual(['09:00', '09:00']);
  });

  it('сохраняет рабочее время целиком и показывает подтверждение', async () => {
    const savedSchedule = {
      timezone: 'Europe/Moscow',
      intervals: [
        { weekday: 1, startTime: '10:00', endTime: '13:00' },
        { weekday: 1, startTime: '14:00', endTime: '19:00' },
      ],
    };

    vi.mocked(adminScheduleRead).mockResolvedValue({
      data: { timezone: 'Europe/Moscow', intervals: [weekdaySchedule.intervals[0]] },
      error: undefined,
    } as never);
    vi.mocked(adminScheduleReplace).mockResolvedValue({
      data: savedSchedule,
      error: undefined,
    } as never);

    renderSchedulePage();

    await screen.findByText('Часовой пояс: Europe/Moscow');

    fireEvent.change(screen.getByLabelText('Начало'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Конец'), { target: { value: '13:00' } });

    fireEvent.click(screen.getByRole('button', { name: 'Добавить интервал' }));

    const starts = screen.getAllByLabelText('Начало') as HTMLInputElement[];
    const ends = screen.getAllByLabelText('Конец') as HTMLInputElement[];

    fireEvent.change(starts[1], { target: { value: '14:00' } });
    fireEvent.change(ends[1], { target: { value: '19:00' } });

    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => {
      expect(adminScheduleReplace).toHaveBeenCalledWith({
        body: { intervals: savedSchedule.intervals },
      });
    });

    expect(await screen.findByText('Рабочее время сохранено')).toBeDefined();
  });

  it('показывает ошибку валидации рядом с полем и сохраняет введённые данные', async () => {
    vi.mocked(adminScheduleRead).mockResolvedValue({
      data: { timezone: 'Europe/Moscow', intervals: [weekdaySchedule.intervals[0]] },
      error: undefined,
    } as never);
    vi.mocked(adminScheduleReplace).mockResolvedValue({
      data: undefined,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте данные формы.',
        details: [
          {
            field: 'intervals[0].endTime',
            message: 'Конец интервала должен быть позже начала.',
          },
        ],
      },
    } as never);

    renderSchedulePage();

    await screen.findByText('Часовой пояс: Europe/Moscow');

    fireEvent.change(screen.getByLabelText('Начало'), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText('Конец'), { target: { value: '09:00' } });

    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Конец интервала должен быть позже начала.')).toBeDefined();
    expect((screen.getByLabelText('Начало') as HTMLInputElement).value).toBe('18:00');
    expect((screen.getByLabelText('Конец') as HTMLInputElement).value).toBe('09:00');
    expect(screen.queryByText('Рабочее время сохранено')).toBeNull();
  });
});
