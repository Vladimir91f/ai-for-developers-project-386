import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminEventTypesCreate, eventTypesList } from '../api/generated';
import { AdminEventTypesPage } from './AdminEventTypesPage';

vi.mock('../api/generated', () => ({
  eventTypesList: vi.fn(),
  adminEventTypesCreate: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(eventTypesList).mockReset();
  vi.mocked(adminEventTypesCreate).mockReset();
});

const introCall = {
  id: 'intro-call',
  title: 'Знакомство',
  description: 'Короткий созвон, чтобы обсудить задачу.',
  durationMinutes: 30,
};

function renderAdminPage() {
  return render(
    <MantineProvider>
      <MemoryRouter>
        <AdminEventTypesPage />
      </MemoryRouter>
    </MantineProvider>,
  );
}

async function fillForm(dialog: ReturnType<typeof within>): Promise<void> {
  fireEvent.change(dialog.getByLabelText(/Идентификатор/), { target: { value: 'intro-call' } });
  fireEvent.change(dialog.getByLabelText(/Название/), { target: { value: 'Знакомство' } });
  fireEvent.change(dialog.getByLabelText(/Описание/), {
    target: { value: 'Короткий созвон, чтобы обсудить задачу.' },
  });
  fireEvent.change(dialog.getByLabelText(/Длительность, минут/), { target: { value: '30' } });
}

describe('AdminEventTypesPage', () => {
  it('показывает пустое состояние, когда типов встреч нет', async () => {
    vi.mocked(eventTypesList).mockResolvedValue({ data: [], error: undefined } as never);

    renderAdminPage();

    expect(await screen.findByText('Пока нет типов встреч')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Типы встреч' })).toBeDefined();
  });

  it('показывает созданные типы встреч', async () => {
    vi.mocked(eventTypesList).mockResolvedValue({ data: [introCall], error: undefined } as never);

    renderAdminPage();

    expect(await screen.findByRole('cell', { name: 'Знакомство' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'intro-call' })).toBeDefined();
    expect(screen.getByRole('cell', { name: '30 мин' })).toBeDefined();
  });

  it('создаёт тип встречи из формы и обновляет список', async () => {
    vi.mocked(eventTypesList)
      .mockResolvedValueOnce({ data: [], error: undefined } as never)
      .mockResolvedValueOnce({ data: [introCall], error: undefined } as never);
    vi.mocked(adminEventTypesCreate).mockResolvedValue({
      data: introCall,
      error: undefined,
    } as never);

    renderAdminPage();

    expect(await screen.findByText('Пока нет типов встреч')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }));

    const dialog = within(await screen.findByRole('dialog'));

    await fillForm(dialog);
    fireEvent.click(dialog.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => {
      expect(adminEventTypesCreate).toHaveBeenCalledWith({ body: introCall });
    });

    expect(await screen.findByRole('cell', { name: 'Знакомство' })).toBeDefined();
  });

  it('показывает ошибку валидации и оставляет форму открытой', async () => {
    vi.mocked(eventTypesList).mockResolvedValue({ data: [], error: undefined } as never);
    vi.mocked(adminEventTypesCreate).mockResolvedValue({
      data: undefined,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте данные формы.',
        details: [{ field: 'id', message: 'Слишком длинное значение: максимум 64.' }],
      },
    } as never);

    renderAdminPage();

    expect(await screen.findByText('Пока нет типов встреч')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }));

    const dialog = within(await screen.findByRole('dialog'));

    await fillForm(dialog);
    fireEvent.click(dialog.getByRole('button', { name: 'Сохранить' }));

    expect(await dialog.findByText('Проверьте данные формы.')).toBeDefined();
    expect(dialog.getByText('id: Слишком длинное значение: максимум 64.')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('показывает конфликт идентификатора отдельным сообщением', async () => {
    vi.mocked(eventTypesList).mockResolvedValue({ data: [], error: undefined } as never);
    vi.mocked(adminEventTypesCreate).mockResolvedValue({
      data: undefined,
      error: { code: 'EVENT_TYPE_ID_TAKEN', message: 'Тип встречи «intro-call» уже существует.' },
    } as never);

    renderAdminPage();

    expect(await screen.findByText('Пока нет типов встреч')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Создать тип встречи' }));

    const dialog = within(await screen.findByRole('dialog'));

    await fillForm(dialog);
    fireEvent.click(dialog.getByRole('button', { name: 'Сохранить' }));

    expect(await dialog.findByText('Тип встречи «intro-call» уже существует.')).toBeDefined();
  });
});
