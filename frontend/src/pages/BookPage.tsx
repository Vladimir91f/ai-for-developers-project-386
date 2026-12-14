import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { EventType } from '../api/generated';
import { eventTypesList } from '../api/generated';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; eventTypes: EventType[] }
  | { status: 'failed' };

/** Страница записи: список типов встреч, опубликованных владельцем. */
export function BookPage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    eventTypesList()
      .then(({ data }) => {
        if (!active) {
          return;
        }

        setState(data ? { status: 'ready', eventTypes: data } : { status: 'failed' });
      })
      .catch(() => {
        if (active) {
          setState({ status: 'failed' });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <Stack gap="xs">
          <Title order={1} size="h2">
            Запись
          </Title>

          <Text c="dimmed">Выберите тип встречи, чтобы посмотреть свободные слоты.</Text>
        </Stack>

        {state.status === 'loading' ? <Loader data-testid="event-types-loader" /> : null}

        {state.status === 'failed' ? (
          <Alert color="red" title="Не удалось загрузить типы встреч">
            Обновите страницу и попробуйте ещё раз.
          </Alert>
        ) : null}

        {state.status === 'ready' && state.eventTypes.length === 0 ? (
          <Card withBorder padding="lg" radius="md">
            <Text c="dimmed">Пока нет типов встреч</Text>
          </Card>
        ) : null}

        {state.status === 'ready' && state.eventTypes.length > 0 ? (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            {state.eventTypes.map((eventType) => (
              <Card key={eventType.id} withBorder padding="lg" radius="md">
                <Stack gap="sm" h="100%" justify="space-between">
                  <Stack gap="xs">
                    <Title order={3} size="h4">
                      {eventType.title}
                    </Title>

                    <Text size="sm" c="dimmed">
                      {eventType.description}
                    </Text>

                    <Text size="sm" fw={600}>
                      {eventType.durationMinutes} мин
                    </Text>
                  </Stack>

                  <Group>
                    <Button component={Link} to={`/book/${eventType.id}`} variant="light">
                      Записаться
                    </Button>
                  </Group>
                </Stack>
              </Card>
            ))}
          </SimpleGrid>
        ) : null}
      </Stack>
    </Container>
  );
}
