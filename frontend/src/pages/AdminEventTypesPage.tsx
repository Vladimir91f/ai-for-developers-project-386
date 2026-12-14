import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Modal,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useCallback, useEffect, useState } from 'react';
import type { EventType, EventTypeIdTaken, NotFoundError, ValidationError } from '../api/generated';
import {
  adminEventTypesCreate,
  adminEventTypesRemove,
  adminEventTypesUpdate,
  eventTypesList,
} from '../api/generated';
import { AdminTabs } from '../components/AdminTabs';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; eventTypes: EventType[] }
  | { status: 'failed' };

type FormError = {
  message: string;
  details?: string[];
};

type FormValues = {
  id: string;
  title: string;
  description: string;
  durationMinutes: string;
};

const emptyForm: FormValues = {
  id: '',
  title: '',
  description: '',
  durationMinutes: '',
};

/** Переводит тип встречи в значения формы редактирования. */
function formFrom(eventType: EventType): FormValues {
  return {
    id: eventType.id,
    title: eventType.title,
    description: eventType.description,
    durationMinutes: String(eventType.durationMinutes),
  };
}

/** Переводит тело ошибки контракта в понятное сообщение формы. */
function formErrorFrom(error: ValidationError | EventTypeIdTaken | NotFoundError): FormError {
  if (error.code === 'VALIDATION_ERROR' && error.details && error.details.length > 0) {
    return {
      message: error.message,
      details: error.details.map((detail) => `${detail.field}: ${detail.message}`),
    };
  }

  return { message: error.message };
}

/** Админский экран типов встреч: список, создание, изменение и удаление. */
export function AdminEventTypesPage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [formOpened, setFormOpened] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<FormError | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const showEventTypes = useCallback((eventTypes: EventType[] | undefined): void => {
    setState(eventTypes ? { status: 'ready', eventTypes } : { status: 'failed' });
  }, []);

  useEffect(() => {
    let active = true;

    eventTypesList()
      .then(({ data }) => {
        if (active) {
          showEventTypes(data);
        }
      })
      .catch(() => {
        if (active) {
          showEventTypes(undefined);
        }
      });

    return () => {
      active = false;
    };
  }, [showEventTypes]);

  const reloadEventTypes = async (): Promise<void> => {
    try {
      const { data } = await eventTypesList();
      showEventTypes(data);
    } catch {
      showEventTypes(undefined);
    }
  };

  const openCreateForm = (): void => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError(null);
    setFormOpened(true);
  };

  const openEditForm = (eventType: EventType): void => {
    setEditingId(eventType.id);
    setForm(formFrom(eventType));
    setFormError(null);
    setFormOpened(true);
  };

  const closeForm = (): void => {
    setFormOpened(false);
  };

  const openDeleteConfirm = (eventType: EventType): void => {
    setDeleteTarget(eventType);
    setDeleteError(null);
  };

  const closeDeleteConfirm = (): void => {
    setDeleteTarget(null);
  };

  const updateField = (field: keyof FormValues, value: string): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submitForm = async (): Promise<void> => {
    setSaving(true);
    setFormError(null);

    const body = {
      title: form.title.trim(),
      description: form.description.trim(),
      durationMinutes: Number(form.durationMinutes),
    };

    try {
      const result = editingId
        ? await adminEventTypesUpdate({ path: { id: editingId }, body })
        : await adminEventTypesCreate({ body: { id: form.id.trim(), ...body } });

      if (result.error) {
        setFormError(formErrorFrom(result.error));
        return;
      }

      setFormOpened(false);
      setForm(emptyForm);
      await reloadEventTypes();
    } catch {
      setFormError({ message: 'Не удалось сохранить тип встречи. Попробуйте ещё раз.' });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      const result = await adminEventTypesRemove({ path: { id: deleteTarget.id } });

      if (result.error) {
        setDeleteError(result.error.message);
        return;
      }

      setDeleteTarget(null);
      await reloadEventTypes();
    } catch {
      setDeleteError('Не удалось удалить тип встречи. Попробуйте ещё раз.');
    } finally {
      setDeleting(false);
    }
  };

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

          <Button onClick={openCreateForm}>Создать тип встречи</Button>
        </Group>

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
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Название</Table.Th>
                <Table.Th>Идентификатор</Table.Th>
                <Table.Th>Длительность</Table.Th>
                <Table.Th>Действия</Table.Th>
              </Table.Tr>
            </Table.Thead>

            <Table.Tbody>
              {state.eventTypes.map((eventType) => (
                <Table.Tr key={eventType.id}>
                  <Table.Td>{eventType.title}</Table.Td>
                  <Table.Td>{eventType.id}</Table.Td>
                  <Table.Td>{eventType.durationMinutes} мин</Table.Td>
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      <Button
                        variant="subtle"
                        size="compact-sm"
                        onClick={() => openEditForm(eventType)}
                      >
                        Изменить
                      </Button>

                      <Button
                        variant="subtle"
                        color="red"
                        size="compact-sm"
                        onClick={() => openDeleteConfirm(eventType)}
                      >
                        Удалить
                      </Button>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        ) : null}
      </Stack>

      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={editingId ? 'Изменить тип встречи' : 'Новый тип встречи'}
        transitionProps={{ duration: 0 }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitForm();
          }}
        >
          <Stack gap="md">
            {formError ? (
              <Alert color="red" title={formError.message}>
                {formError.details ? (
                  <Stack gap={4}>
                    {formError.details.map((detail) => (
                      <Text key={detail} size="sm">
                        {detail}
                      </Text>
                    ))}
                  </Stack>
                ) : null}
              </Alert>
            ) : null}

            <TextInput
              label="Идентификатор"
              description="Строчные латинские буквы, цифры и дефисы."
              placeholder="intro-call"
              value={form.id}
              disabled={editingId !== null}
              onChange={(event) => updateField('id', event.currentTarget.value)}
              required
            />

            <TextInput
              label="Название"
              placeholder="Знакомство"
              value={form.title}
              onChange={(event) => updateField('title', event.currentTarget.value)}
              required
            />

            <Textarea
              label="Описание"
              description="Что будет на встрече."
              minRows={2}
              value={form.description}
              onChange={(event) => updateField('description', event.currentTarget.value)}
              required
            />

            <TextInput
              label="Длительность, минут"
              description="От 5 до 480, кратно 5."
              inputMode="numeric"
              value={form.durationMinutes}
              onChange={(event) => updateField('durationMinutes', event.currentTarget.value)}
              required
            />

            <Group justify="flex-end">
              <Button variant="default" onClick={closeForm}>
                Отмена
              </Button>

              <Button type="submit" loading={saving}>
                Сохранить
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal
        opened={deleteTarget !== null}
        onClose={closeDeleteConfirm}
        title="Удалить тип встречи"
        transitionProps={{ duration: 0 }}
      >
        <Stack gap="md">
          {deleteError ? (
            <Alert color="red" title={deleteError}>
              Тип встречи не удалён.
            </Alert>
          ) : null}

          <Text>
            Удалить тип встречи «{deleteTarget?.title}» ({deleteTarget?.id})? Существующие записи
            сохранятся и останутся у владельца.
          </Text>

          <Group justify="flex-end">
            <Button variant="default" onClick={closeDeleteConfirm}>
              Отмена
            </Button>

            <Button color="red" loading={deleting} onClick={() => void confirmDelete()}>
              Удалить
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  );
}
