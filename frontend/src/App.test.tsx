import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';

function renderApp() {
  return render(
    <MantineProvider>
      <App />
    </MantineProvider>,
  );
}

describe('App', () => {
  it('показывает в шапке ссылки на запись и предстоящие события', () => {
    renderApp();

    const header = within(screen.getByRole('banner'));

    expect(header.getByRole('link', { name: 'Записаться' }).getAttribute('href')).toBe('/book');
    expect(header.getByRole('link', { name: 'Предстоящие события' }).getAttribute('href')).toBe(
      '/events',
    );
  });

  it('ведёт с главной на страницу записи', () => {
    renderApp();

    const header = within(screen.getByRole('banner'));
    fireEvent.click(header.getByRole('link', { name: 'Записаться' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Запись' })).toBeDefined();
  });
});
