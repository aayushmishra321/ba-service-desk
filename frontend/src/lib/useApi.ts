import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, type Envelope } from './api';

/** Loads `path` (re-runs when it changes). Pass null to skip. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; meta: Envelope<T>['meta']; error: ApiError | null; loading: boolean }>({
    data: null,
    meta: undefined,
    error: null,
    loading: !!path,
  });
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const ticket = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await api.get<T>(path);
      if (ticket === latest.current) setState({ data: r.data, meta: r.meta, error: null, loading: false });
    } catch (e) {
      if (ticket === latest.current) {
        setState((s) => ({ ...s, error: e instanceof ApiError ? e : new ApiError(0, 'ERROR', 'Unexpected error'), loading: false }));
      }
    }
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);

  const setData = useCallback((data: T) => setState((s) => ({ ...s, data })), []);
  return { ...state, reload: load, setData };
}
