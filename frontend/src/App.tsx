import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Code,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { healthPing } from './api/generated/sdk.gen';
import type { PingResponse } from './api/generated/types.gen';
import { apiClient } from './api/client';

type PingState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: PingResponse }
  | { status: 'error'; message: string };

export default function App() {
  const [ping, setPing] = useState<PingState>({ status: 'idle' });

  const checkApi = async () => {
    setPing({ status: 'loading' });
    const { data, error } = await healthPing({ client: apiClient, throwOnError: false });

    if (error) {
      setPing({
        status: 'error',
        message: typeof error === 'string' ? error : JSON.stringify(error),
      });
      return;
    }

    if (!data) {
      setPing({ status: 'error', message: 'Пустой ответ API' });
      return;
    }

    setPing({ status: 'success', data });
  };

  return (
    <Container size="sm" py="xl">
      <Stack gap="lg">
        <div>
          <Title order={1}>AI for Developers</Title>
          <Text c="dimmed">Фронтенд на React + Vite + Mantine</Text>
        </div>

        <Card withBorder padding="lg" radius="md">
          <Stack gap="md">
            <Group justify="space-between">
              <Text fw={600}>Проверка API</Text>
              <Badge variant="light">GET /ping</Badge>
            </Group>

            <Text size="sm" c="dimmed">
              Клиент сгенерирован из контракта OpenAPI 3.1.
            </Text>

            <Group>
              <Button
                onClick={checkApi}
                loading={ping.status === 'loading'}
                disabled={ping.status === 'loading'}
              >
                Проверить
              </Button>
              {ping.status === 'loading' && <Loader size="sm" />}
            </Group>

            {ping.status === 'success' && (
              <Alert color="green" title="API отвечает">
                <Stack gap={4}>
                  <Text size="sm">
                    message: <Code>{ping.data.message}</Code>
                  </Text>
                  <Text size="sm">
                    timestamp: <Code>{ping.data.timestamp}</Code>
                  </Text>
                </Stack>
              </Alert>
            )}

            {ping.status === 'error' && (
              <Alert color="red" title="Ошибка запроса">
                <Text size="sm">{ping.message}</Text>
                <Text size="xs" c="dimmed" mt={4}>
                  Бэкенд не запущен? Проверьте, что он слушает порт из vite.config.ts.
                </Text>
              </Alert>
            )}
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
