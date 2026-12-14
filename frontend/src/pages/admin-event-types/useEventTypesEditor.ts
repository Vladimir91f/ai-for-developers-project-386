import { useState } from 'react';
import type {
  EventType,
  EventTypeIdTaken,
  NotFoundError,
  ValidationError,
} from '../../api/generated';
import {
  adminEventTypesCreate,
  adminEventTypesRemove,
  adminEventTypesUpdate,
} from '../../api/generated';

/** Значения формы создания и редактирования типа встречи. */
export type FormValues = {
  id: string;
  title: string;
  description: string;
  durationMinutes: string;
};

/** Ошибка формы: общее сообщение и, для валидации, детали по полям. */
export type FormError = {
  message: string;
  details?: string[];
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

/**
 * Состояние CRUD типов встреч: форма, сохранение и подтверждение удаления.
 *
 * Загрузкой списка владеет страница через `useLoad`; хук только вызывает
 * `reload` после успешного изменения.
 */
export function useEventTypesEditor() {
  const [formOpened, setFormOpened] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<FormError | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  const submitForm = async (reload: () => Promise<boolean>): Promise<void> => {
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
      await reload();
    } catch {
      setFormError({ message: 'Не удалось сохранить тип встречи. Попробуйте ещё раз.' });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async (reload: () => Promise<boolean>): Promise<void> => {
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
      await reload();
    } catch {
      setDeleteError('Не удалось удалить тип встречи. Попробуйте ещё раз.');
    } finally {
      setDeleting(false);
    }
  };

  return {
    formOpened,
    editingId,
    form,
    saving,
    formError,
    deleteTarget,
    deleting,
    deleteError,
    openCreateForm,
    openEditForm,
    closeForm,
    openDeleteConfirm,
    closeDeleteConfirm,
    updateField,
    submitForm,
    confirmDelete,
  };
}
