import {
  Button,
  Card,
  Container,
  Group,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/ArrowRightIcon';

const steps = [
  {
    number: '1',
    title: 'Настройте встречи',
    text: 'Выберите, какие встречи вы предлагаете и в какие часы готовы их проводить.',
  },
  {
    number: '2',
    title: 'Выберите слот',
    text: 'Свободные слоты собираются из рабочего времени и уже занятых встреч.',
  },
  {
    number: '3',
    title: 'Подтвердите запись',
    text: 'Запись сразу появится в списке предстоящих событий.',
  },
];

/** Главная страница: рассказывает про сервис и ведёт на страницу записи. */
export function HomePage() {
  return (
    <Container size="lg" py="xl">
      <Stack gap="xl">
        <Stack gap="md" maw={640}>
          <Title order={1} size="2.75rem">
            Календарь звонков
          </Title>

          <Text size="lg" c="dimmed">
            Выберите свободный слот и запишитесь на встречу — без переписки и согласований.
            Настройки встреч и рабочего времени тоже здесь.
          </Text>

          <Group>
            <Button
              component={Link}
              to="/book"
              size="md"
              rightSection={<ArrowRightIcon />}
              style={{ cursor: 'pointer' }}
            >
              Записаться
            </Button>
          </Group>
        </Stack>

        <Stack gap="md">
          <Title order={2} size="h3">
            Как это работает
          </Title>

          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            {steps.map((step) => (
              <Card key={step.number} withBorder padding="lg" radius="md">
                <Stack gap="sm">
                  <ThemeIcon variant="light" size="lg" radius="xl">
                    {step.number}
                  </ThemeIcon>

                  <Text fw={600}>{step.title}</Text>

                  <Text size="sm" c="dimmed">
                    {step.text}
                  </Text>
                </Stack>
              </Card>
            ))}
          </SimpleGrid>
        </Stack>
      </Stack>
    </Container>
  );
}
