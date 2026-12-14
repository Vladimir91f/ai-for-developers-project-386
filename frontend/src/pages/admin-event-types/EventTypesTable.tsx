import { Button, Group, Table } from '@mantine/core';
import type { EventType } from '../../api/generated';

type EventTypesTableProps = {
  eventTypes: readonly EventType[];
  onEdit: (eventType: EventType) => void;
  onDelete: (eventType: EventType) => void;
};

/** Таблица типов встреч с действиями владельца. */
export function EventTypesTable({ eventTypes, onEdit, onDelete }: EventTypesTableProps) {
  return (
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
        {eventTypes.map((eventType) => (
          <Table.Tr key={eventType.id}>
            <Table.Td>{eventType.title}</Table.Td>
            <Table.Td>{eventType.id}</Table.Td>
            <Table.Td>{eventType.durationMinutes} мин</Table.Td>
            <Table.Td>
              <Group gap="xs" wrap="nowrap">
                <Button variant="subtle" size="compact-sm" onClick={() => onEdit(eventType)}>
                  Изменить
                </Button>

                <Button
                  variant="subtle"
                  color="red"
                  size="compact-sm"
                  onClick={() => onDelete(eventType)}
                >
                  Удалить
                </Button>
              </Group>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
