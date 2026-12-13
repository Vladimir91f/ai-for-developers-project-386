import { Container, Stack, Text, Title } from '@mantine/core';

type PlaceholderPageProps = {
  /** Заголовок страницы, которая ещё не реализована. */
  title: string;
};

/** Временная страница для разделов, которые появятся в следующих шагах. */
export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <Container size="lg" py="xl">
      <Stack gap="sm">
        <Title order={1} size="h2">
          {title}
        </Title>

        <Text c="dimmed">Раздел в разработке.</Text>
      </Stack>
    </Container>
  );
}
