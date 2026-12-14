import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { eventTypesList } from './api/generated';

vi.mock('./api/generated', () => ({
  adminBookingsCancel: vi.fn(),
  adminBookingsList: vi.fn(),
  adminEventTypesCreate: vi.fn(),
  eventTypesList: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(eventTypesList).mockResolvedValue({ data: [], error: undefined } as never);
});

function renderApp() {
  return render(
    <MantineProvider>
      <App />
    </MantineProvider>,
  );
}

describe('App', () => {
  it('показывает в шапке ссылки на запись и админку', () => {
    renderApp();

    const header = within(screen.getByRole('banner'));

    expect(header.getByRole('link', { name: 'Записаться' }).getAttribute('href')).toBe('/book');
    expect(header.getByRole('link', { name: 'Админка' }).getAttribute('href')).toBe(
      '/admin/event-types',
    );
  });

  it('ведёт с главной на страницу записи', async () => {
    renderApp();

    const header = within(screen.getByRole('banner'));
    fireEvent.click(header.getByRole('link', { name: 'Записаться' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Запись' })).toBeDefined();
  });

  it('ведёт в админку типов встреч', async () => {
    renderApp();

    const header = within(screen.getByRole('banner'));
    fireEvent.click(header.getByRole('link', { name: 'Админка' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Типы встреч' })).toBeDefined();
  });
});
