import { Alert, Button, Group, Modal, Stack, Text, Textarea, TextInput } from '@mantine/core';
import type { FormError, FormValues } from './useEventTypesEditor';

type EventTypeFormModalProps = {
  opened: boolean;
  editing: boolean;
  form: FormValues;
  saving: boolean;
  error: FormError | null;
  onChange: (field: keyof FormValues, value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
};

/** Модальная форма создания и редактирования типа встречи. */
export function EventTypeFormModal({
  opened,
  editing,
  form,
  saving,
  error,
  onChange,
  onClose,
  onSubmit,
}: EventTypeFormModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={editing ? 'Изменить тип встречи' : 'Новый тип встречи'}
      transitionProps={{ duration: 0 }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <Stack gap="md">
          {error ? (
            <Alert color="red" title={error.message}>
              {error.details ? (
                <Stack gap={4}>
                  {error.details.map((detail) => (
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
            disabled={editing}
            onChange={(event) => onChange('id', event.currentTarget.value)}
            required
          />

          <TextInput
            label="Название"
            placeholder="Знакомство"
            value={form.title}
            onChange={(event) => onChange('title', event.currentTarget.value)}
            required
          />

          <Textarea
            label="Описание"
            description="Что будет на встрече."
            minRows={2}
            value={form.description}
            onChange={(event) => onChange('description', event.currentTarget.value)}
            required
          />

          <TextInput
            label="Длительность, минут"
            description="От 5 до 480, кратно 5."
            inputMode="numeric"
            value={form.durationMinutes}
            onChange={(event) => onChange('durationMinutes', event.currentTarget.value)}
            required
          />

          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Отмена
            </Button>

            <Button type="submit" loading={saving}>
              Сохранить
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
