import { AppShell, Container, Group, Text } from '@mantine/core';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import classes from './App.module.css';
import { CalendarIcon } from './components/CalendarIcon';
import { AdminBookingsPage } from './pages/AdminBookingsPage';
import { AdminEventTypesPage } from './pages/AdminEventTypesPage';
import { AdminSchedulePage } from './pages/AdminSchedulePage';
import { BookEventPage } from './pages/BookEventPage';
import { BookPage } from './pages/BookPage';
import { HomePage } from './pages/HomePage';

/** Каркас приложения: шапка со ссылками и страницы по маршрутам. */
export default function App() {
  return (
    <BrowserRouter>
      <AppShell header={{ height: 64 }} padding="md">
        <AppShell.Header>
          <Container size="lg" h="100%">
            <Group h="100%" justify="space-between" wrap="nowrap">
              <Link
                to="/"
                style={{
                  alignItems: 'center',
                  color: 'inherit',
                  cursor: 'pointer',
                  display: 'flex',
                  gap: 8,
                  textDecoration: 'none',
                }}
              >
                <CalendarIcon />

                <Text fw={700} size="lg">
                  Календарь звонков
                </Text>
              </Link>

              <Group gap="lg" wrap="nowrap">
                <Link className={classes.navLink} to="/book">
                  Записаться
                </Link>
                <Link className={classes.navLink} to="/admin/event-types">
                  Админка
                </Link>
              </Group>
            </Group>
          </Container>
        </AppShell.Header>

        <AppShell.Main>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/book" element={<BookPage />} />
            <Route path="/book/:eventTypeId" element={<BookEventPage />} />
            <Route path="/admin/event-types" element={<AdminEventTypesPage />} />
            <Route path="/admin/schedule" element={<AdminSchedulePage />} />
            <Route path="/admin/bookings" element={<AdminBookingsPage />} />
          </Routes>
        </AppShell.Main>
      </AppShell>
    </BrowserRouter>
  );
}
