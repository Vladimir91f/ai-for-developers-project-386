import { Alert, Button, Card, Container, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { useCallback } from 'react';
import { adminEventTypesList } from '../api/generated';
import { AdminTabs } from '../components/AdminTabs';
import { useLoad } from '../hooks/useLoad';
import { DeleteEventTypeModal } from './admin-event-types/DeleteEventTypeModal';
import { EventTypeFormModal } from './admin-event-types/EventTypeFormModal';
import { EventTypesTable } from './admin-event-types/EventTypesTable';
import { useEventTypesEditor } from './admin-event-types/useEventTypesEditor';

/** Админский экран типов встреч: список, создание, изменение и удаление. */
export function AdminEventTypesPage() {
  const loadEventTypes = useCallback(async () => adminEventTypesList(), []);
  const { state, reload } = useLoad(loadEventTypes);
  const editor = useEventTypesEditor();

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <AdminTabs />

        <Group justify="space-between" align="flex-start">
          <Stack gap="xs">
            <Title order={1} size="h2">
              Типы встреч
            </Title>

            <Text c="dimmed">Эти типы встреч видят гости на странице записи.</Text>
          </Stack>

          <Button onClick={editor.openCreateForm}>Создать тип встречи</Button>
        </Group>

        {state.status === 'loading' ? <Loader data-testid="event-types-loader" /> : null}

        {state.status === 'error' ? (
          <Alert color="red" title="Не удалось загрузить типы встреч">
            Обновите страницу и попробуйте ещё раз.
          </Alert>
        ) : null}

        {state.status === 'ready' && state.data.length === 0 ? (
          <Card withBorder padding="lg" radius="md">
            <Text c="dimmed">Пока нет типов встреч</Text>
          </Card>
        ) : null}

        {state.status === 'ready' && state.data.length > 0 ? (
          <EventTypesTable
            eventTypes={state.data}
            onEdit={editor.openEditForm}
            onDelete={editor.openDeleteConfirm}
          />
        ) : null}
      </Stack>

      <EventTypeFormModal
        opened={editor.formOpened}
        editing={editor.editingId !== null}
        form={editor.form}
        saving={editor.saving}
        error={editor.formError}
        onChange={editor.updateField}
        onClose={editor.closeForm}
        onSubmit={() => void editor.submitForm(reload)}
      />

      <DeleteEventTypeModal
        target={editor.deleteTarget}
        deleting={editor.deleting}
        error={editor.deleteError}
        onConfirm={() => void editor.confirmDelete(reload)}
        onClose={editor.closeDeleteConfirm}
      />
    </Container>
  );
}
