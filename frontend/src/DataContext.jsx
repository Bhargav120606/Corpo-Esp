import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, probeApi } from './api.js';

const DataContext = createContext(null);
export const useData = () => useContext(DataContext);

const RECHECK_MS = 20_000;

/** Holds the data mode (checking, live or demo) and the state of the current analysis run. */
export function DataProvider({ children }) {
  const [mode, setMode] = useState('checking');
  const [version, setVersion] = useState(0); // goes up to make every screen reload
  const [run, setRun] = useState({ status: 'idle' });
  const probing = useRef(null);

  const recheck = useCallback(() => {
    probing.current ??= probeApi().then(setMode).finally(() => { probing.current = null; });
    return probing.current;
  }, []);

  useEffect(() => { recheck(); }, [recheck]);

  // In demo mode, keep looking for the API so live data appears without a page reload.
  useEffect(() => {
    if (mode !== 'demo') return undefined;
    const timer = setInterval(recheck, RECHECK_MS);
    window.addEventListener('focus', recheck);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', recheck);
    };
  }, [mode, recheck]);

  const client = useMemo(() => (mode === 'checking' ? null : createClient(mode)), [mode]);

  const runAnalysis = useCallback(async () => {
    setRun({ status: 'running' });
    try {
      const result = await client.run();
      setRun({ status: 'done', result });
      setVersion((v) => v + 1);
    } catch (error) {
      setRun({ status: 'error', error });
      if (error.kind === 'network') recheck();
    }
  }, [client, recheck]);

  const value = useMemo(
    () => ({ mode, client, version, recheck, run, runAnalysis }),
    [mode, client, version, recheck, run, runAnalysis],
  );
  return <DataContext value={value}>{children}</DataContext>;
}

/**
 * Loads data for a screen: useResource((api) => api.caseById(id), [id]).
 * Reloads when the mode changes or an analysis run finishes.
 */
export function useResource(load, deps = []) {
  const { client, version, recheck } = useData();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    if (!client) return undefined;
    let current = true;
    setState({ status: 'loading' });
    load(client).then(
      (data) => current && setState({ status: 'ready', data }),
      (error) => {
        if (!current) return;
        setState({ status: 'error', error });
        if (error.kind === 'network') recheck(); // the API may have gone down
      },
    );
    return () => { current = false; };
    // `load` is a new function on each render; `deps` says when it really changes.
  }, [client, version, attempt, recheck, ...deps]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
