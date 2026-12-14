import { useCallback, useEffect, useState } from 'react';

/** Ответ сгенерированного SDK: данные есть только при успехе. */
type LoadResult<T> = { data?: T };

/** Состояние загрузки данных экрана. */
type LoadState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' };

/** Загрузка данных экрана и повторный запрос после изменения. */
type UseLoadResult<T> = {
  state: LoadState<T>;
  /** Перезапрашивает данные; `false` — запрос не удался. */
  reload: () => Promise<boolean>;
};

/**
 * Загружает данные при монтировании и умеет перезапросить их.
 *
 * `load` должен быть стабильным (`useCallback`): эффект перезапускается при
 * смене функции. Ошибка и отсутствие данных дают явное состояние `error`, а не
 * `undefined`, поэтому экран не кодирует сбой через пустое значение.
 */
export function useLoad<T>(load: () => Promise<LoadResult<T>>): UseLoadResult<T> {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    load()
      .then(({ data }) => {
        if (active) {
          setState(data === undefined ? { status: 'error' } : { status: 'ready', data });
        }
      })
      .catch(() => {
        if (active) {
          setState({ status: 'error' });
        }
      });

    return () => {
      active = false;
    };
  }, [load]);

  const reload = useCallback(async (): Promise<boolean> => {
    try {
      const { data } = await load();
      setState(data === undefined ? { status: 'error' } : { status: 'ready', data });

      return data !== undefined;
    } catch {
      setState({ status: 'error' });

      return false;
    }
  }, [load]);

  return { state, reload };
}
