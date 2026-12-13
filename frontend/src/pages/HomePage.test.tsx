import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { HomePage } from './HomePage';

function renderHomePage() {
  return render(
    <MantineProvider>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </MantineProvider>,
  );
}

describe('HomePage', () => {
  it('показывает название и описание сервиса', () => {
    renderHomePage();

    expect(screen.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeDefined();
    expect(screen.getByText(/Выберите свободный слот и запишитесь на встречу/)).toBeDefined();
  });

  it('ведёт на страницу записи главной кнопкой', () => {
    renderHomePage();

    const link = screen.getByRole('link', { name: /Записаться/ });

    expect(link.getAttribute('href')).toBe('/book');
  });

  it('рассказывает про три шага записи', () => {
    renderHomePage();

    expect(screen.getByText('Настройте встречи')).toBeDefined();
    expect(screen.getByText('Выберите слот')).toBeDefined();
    expect(screen.getByText('Подтвердите запись')).toBeDefined();
  });
});
