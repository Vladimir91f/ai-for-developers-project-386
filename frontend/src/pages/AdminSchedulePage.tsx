import {
  Alert,
  Button,
  Container,
  Group,
  Loader,
  NativeSelect,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Schedule, ValidationError, WorkingInterval } from '../api/generated';
import { adminScheduleRead, adminScheduleReplace } from '../api/generated';
import { AdminTabs } from '../components/AdminTabs';

/** Дни недели по контракту: 1 — понедельник, 7 — воскресенье. */
const weekdayOptions = [
  { value: '1', label: 'Понедельник' },
  { value: '2', label: 'Вторник' },
  { value: '3', label: 'Среда' },
  { value: '4', label: 'Четверг' },
  { value: '5', label: 'Пятница' },
  { value: '6', label: 'Суббота' },
  { value: '7', label: 'Воскресенье' },
];

type ScheduleRow = {
  /** Ключ строки для React: не зависит от позиции после удаления. */
  key: number;
  weekday: string;
  startTime: string;
  endTime: string;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; timezone: string }
  | { status: 'failed' };

type RowErrors = {
  weekday?: string;
  startTime?: string;
  endTime?: string;
};

type FormErrors = {
  global: string[];
  rows: Record<number, RowErrors>;
};

const rowFields = ['weekday', 'startTime', 'endTime'] as const;

type RowField = (typeof rowFields)[number];

/** Разбирает поле ошибки вида `intervals[0].startTime`. */
function parseIntervalField(field: string): { index: number; property: RowField } | null {
  const match = /^intervals\[(\d+)\]\.(weekday|startTime|endTime)$/.exec(field);

  if (!match) {
    return null;
  }

  const index = Number(match[1]);
  const property = match[2] as RowField | undefined;

  return property ? { index, property } : null;
}

/** Раскладывает детали ошибки контракта по строкам формы. */
function formErrorsFrom(error: ValidationError, rows: readonly ScheduleRow[]): FormErrors {
  const global: string[] = [];
  const rowsErrors: Record<number, RowErrors> = {};
  const details = error.details ?? [];

  if (details.length === 0) {
    return { global: [error.message], rows: {} };
  }

  for (const detail of details) {
    const parsed = parseIntervalField(detail.field);
    const row = parsed ? rows[parsed.index] : undefined;

    if (!parsed || !row) {
      global.push(detail.message);
      continue;
    }

    const rowErrors = rowsErrors[row.key] ?? {};
    rowErrors[parsed.property] = detail.message;
    rowsErrors[row.key] = rowErrors;
  }

  return { global, rows: rowsErrors };
}

/** Переводит интервал контракта в строку формы. */
function toRequestInterval(row: ScheduleRow): WorkingInterval {
  return {
    weekday: Number(row.weekday),
    startTime: row.startTime,
    endTime: row.endTime,
  };
}

/** Админский экран недельного рабочего времени: интервалы по дням недели. */
export function AdminSchedulePage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [rows, setRows] = useState<ScheduleRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errors, setErrors] = useState<FormErrors | null>(null);
  const nextKey = useRef(0);

  const createRow = useCallback((interval: WorkingInterval): ScheduleRow => {
    nextKey.current += 1;

    return {
      key: nextKey.current,
      weekday: String(interval.weekday),
      startTime: interval.startTime,
      endTime: interval.endTime,
    };
  }, []);

  const showSchedule = useCallback(
    (schedule: Schedule | undefined): void => {
      if (!schedule) {
        setState({ status: 'failed' });
        return;
      }

      setRows(schedule.intervals.map((interval) => createRow(interval)));
      setState({ status: 'ready', timezone: schedule.timezone });
    },
    [createRow],
  );

  useEffect(() => {
    let active = true;

    adminScheduleRead()
      .then(({ data }) => {
        if (active) {
          showSchedule(data);
        }
      })
      .catch(() => {
        if (active) {
          showSchedule(undefined);
        }
      });

    return () => {
      active = false;
    };
  }, [showSchedule]);

  const updateRow = (
    key: number,
    field: Exclude<keyof ScheduleRow, 'key'>,
    value: string,
  ): void => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
    setSaved(false);
  };

  const addRow = (): void => {
    setRows((current) => [
      ...current,
      createRow({ weekday: 1, startTime: '09:00', endTime: '18:00' }),
    ]);
    setSaved(false);
  };

  const removeRow = (key: number): void => {
    setRows((current) => current.filter((row) => row.key !== key));
    setSaved(false);
  };

  const submit = async (): Promise<void> => {
    setSaving(true);
    setSaved(false);
    setErrors(null);

    try {
      const result = await adminScheduleReplace({
        body: { intervals: rows.map(toRequestInterval) },
      });

      if (result.error) {
        setErrors(formErrorsFrom(result.error, rows));
        return;
      }

      if (result.data) {
        showSchedule(result.data);
      }

      setSaved(true);
    } catch {
      setErrors({
        global: ['Не удалось сохранить расписание. Попробуйте ещё раз.'],
        rows: {},
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <AdminTabs />

        <Stack gap="xs">
          <Title order={1} size="h2">
            Рабочее время
          </Title>

          <Text c="dimmed">
            Гости могут записаться только внутри этих интервалов. Изменение не отменяет уже
            созданные записи.
          </Text>
        </Stack>

        {state.status === 'loading' ? <Loader data-testid="schedule-loader" /> : null}

        {state.status === 'failed' ? (
          <Alert color="red" title="Не удалось загрузить расписание">
            Обновите страницу и попробуйте ещё раз.
          </Alert>
        ) : null}

        {state.status === 'ready' ? (
          <>
            <Text>Часовой пояс: {state.timezone}</Text>

            {saved ? (
              <Alert color="green" title="Расписание сохранено">
                Гости увидят новые интервалы сразу.
              </Alert>
            ) : null}

            {errors && errors.global.length > 0 ? (
              <Alert color="red" title="Проверьте расписание">
                <Stack gap={4}>
                  {errors.global.map((message) => (
                    <Text key={message} size="sm">
                      {message}
                    </Text>
                  ))}
                </Stack>
              </Alert>
            ) : null}

            <Stack gap="md">
              {rows.map((row) => {
                const rowErrors = errors?.rows[row.key];

                return (
                  <Group key={row.key} align="flex-start" wrap="nowrap">
                    <NativeSelect
                      label="День недели"
                      data={weekdayOptions}
                      value={row.weekday}
                      error={rowErrors?.weekday}
                      onChange={(event) => updateRow(row.key, 'weekday', event.currentTarget.value)}
                    />

                    <TextInput
                      label="Начало"
                      type="time"
                      value={row.startTime}
                      error={rowErrors?.startTime}
                      onChange={(event) =>
                        updateRow(row.key, 'startTime', event.currentTarget.value)
                      }
                    />

                    <TextInput
                      label="Конец"
                      type="time"
                      value={row.endTime}
                      error={rowErrors?.endTime}
                      onChange={(event) => updateRow(row.key, 'endTime', event.currentTarget.value)}
                    />

                    <Button
                      variant="subtle"
                      color="red"
                      mt="1.6rem"
                      aria-label="Удалить интервал"
                      onClick={() => removeRow(row.key)}
                    >
                      Удалить
                    </Button>
                  </Group>
                );
              })}
            </Stack>

            <Group justify="space-between">
              <Button variant="default" onClick={addRow}>
                Добавить интервал
              </Button>

              <Button loading={saving} onClick={() => void submit()}>
                Сохранить
              </Button>
            </Group>
          </>
        ) : null}
      </Stack>
    </Container>
  );
}
