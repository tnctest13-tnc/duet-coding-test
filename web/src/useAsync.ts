import { useCallback, useEffect, useState } from 'react';

export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T };

type Settled<T> = Exclude<AsyncState<T>, { status: 'loading' }>;

/**
 * Runs `load` on mount and whenever `deps` change, ignoring stale responses.
 * `reload()` re-runs it on demand (e.g. after a mutation) while keeping the
 * current data on screen, so the page does not flash a spinner.
 */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const depsKey = JSON.stringify(deps);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ depsKey: string; state: Settled<T> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => !cancelled && setResult({ depsKey, state: { status: 'ready', data } }),
      (error: unknown) => !cancelled && setResult({ depsKey, state: { status: 'error', error } }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` is re-created each render; depsKey captures what it depends on
  }, [depsKey, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const state: AsyncState<T> =
    result && result.depsKey === depsKey ? result.state : { status: 'loading' };
  return [state, reload] as const;
}
