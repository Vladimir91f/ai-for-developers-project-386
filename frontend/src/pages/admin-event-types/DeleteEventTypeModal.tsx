import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core';
import type { EventType } from '../../api/generated';

type DeleteEventTypeModalProps = {
  target: EventType | null;
  deleting: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

/** Подтверждение удаления типа встречи с объяснением судьбы существующих записей. */
export function DeleteEventTypeModal({
  target,
  deleting,
  error,
  onConfirm,
  onClose,
}: DeleteEventTypeModalProps) {
  return (
    <Modal
      opened={target !== null}
      onClose={onClose}
      title="Удалить тип встречи"
      transitionProps={{ duration: 0 }}
    >
      <Stack gap="md">
        {error ? (
          <Alert color="red" title={error}>
            Тип встречи не удалён.
          </Alert>
        ) : null}

        <Text>
          Удалить тип встречи «{target?.title}» ({target?.id})? Существующие записи сохранятся и
          останутся у владельца.
        </Text>

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Отмена
          </Button>

          <Button color="red" loading={deleting} onClick={onConfirm}>
            Удалить
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
